// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {FHE, ebool, euint32, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title MoneyLock
/// @notice Put money aside under rules you set while calm. Tightening a rule is instant, loosening one takes time.
/// @dev Nobody but the owner ever receives or directs funds: there is no admin, no upgrade path and no fee.
///      Balance, weekly limit, amounts and whether a payment was refused are encrypted. Addresses, timing and the
///      length of the waits are public.
contract MoneyLock is ZamaMultiChainConfig, ReentrancyGuard {
    struct Plan {
        uint32 id; // increases each time the owner starts a plan; old payees never carry over
        bool active;
        uint32 payeeWait;
        uint32 changeWait;
        address friend;
        euint64 balance;
        euint64 limit;
        euint32 refusals;
        euint64 lastSent;
    }

    struct Pending {
        uint64 limitAt;
        uint64 waitsAt;
        uint64 friendAt;
        uint64 closeAt;
        bool closeExtended;
        uint32 payeeWait;
        uint32 changeWait;
        address friend;
        euint64 limit;
    }

    struct Day {
        uint64 number;
        euint64 spent;
    }

    uint32 public constant MAX_WAIT = 30 days;
    /// @notice A change left unused this long after its wait expires, so it cannot be kept armed for a weak moment.
    uint32 public constant USE_WITHIN = 2 days;
    uint256 public constant MAX_FIRST_PAYEES = 5;
    uint256 private constant WINDOW = 7;

    IERC7984 public immutable token;
    uint32 public immutable minWait;

    mapping(address owner => Plan) private _plans;
    mapping(address owner => Pending) private _pending;
    mapping(address owner => Day[WINDOW]) private _days;
    mapping(address owner => mapping(uint32 planId => mapping(address payee => uint64))) private _payeeReadyAt;

    event PlanStarted(address indexed owner, uint32 indexed planId, address friend, uint32 payeeWait, uint32 changeWait);
    event Deposited(address indexed owner);
    event PaymentAttempted(address indexed owner, address indexed payee);
    event PayeeAdded(address indexed owner, address indexed payee, uint64 readyAt);
    event PayeeRemoved(address indexed owner, address indexed payee, address by);
    event ChangeRequested(address indexed owner, Change indexed change, uint64 readyAt);
    event ChangeCancelled(address indexed owner, Change indexed change, address by);
    event ChangeApplied(address indexed owner, Change indexed change);
    event CloseExtended(address indexed owner, uint64 readyAt);

    enum Change {
        Limit,
        Waits,
        Friend,
        Close
    }

    error PlanAlreadyActive();
    error NoActivePlan();
    error WaitOutOfRange();
    error InvalidAddress();
    error TooManyPayees();
    error PayeeAlreadyAdded();
    error PayeeNotFound();
    error PayeeNotReady(uint64 readyAt);
    error PayeeAlreadyReady();
    error NothingPending();
    error StillWaiting(uint64 readyAt);
    error ChangeExpired(uint64 readyAt);
    error AlreadyExtended();
    error TooLate();
    error CloseCannotBeRefused();
    error NotTheFriend();
    error UntrustedHandle();

    modifier withPlan() {
        if (!_plans[msg.sender].active) revert NoActivePlan();
        _;
    }

    constructor(IERC7984 token_, uint32 minWait_) {
        if (address(token_).code.length == 0) revert InvalidAddress();
        if (minWait_ == 0 || minWait_ > MAX_WAIT) revert WaitOutOfRange();
        token = token_;
        minWait = minWait_;
    }

    // ------------------------------------------------------------------ owner

    /// @param friend Optional. Can cancel pending changes and delay a close once. Can never see amounts or move money.
    /// @param firstPayees Trusted while calm, so payable at once. Include your own wallet to be able to draw allowance.
    function startPlan(
        externalEuint64 weeklyLimit,
        bytes calldata proof,
        uint32 payeeWait,
        uint32 changeWait,
        address friend,
        address[] calldata firstPayees
    ) external {
        Plan storage p = _plans[msg.sender];
        if (p.active) revert PlanAlreadyActive();
        _checkWait(payeeWait);
        _checkWait(changeWait);
        if (friend == msg.sender) revert InvalidAddress();
        if (firstPayees.length > MAX_FIRST_PAYEES) revert TooManyPayees();

        uint32 id = ++p.id;
        p.active = true;
        p.payeeWait = payeeWait;
        p.changeWait = changeWait;
        p.friend = friend;
        p.limit = _keep(FHE.fromExternal(weeklyLimit, proof), msg.sender);
        p.balance = _keep(FHE.asEuint64(0), msg.sender);
        p.lastSent = _keep(FHE.asEuint64(0), msg.sender);
        euint32 none = FHE.asEuint32(0);
        FHE.allowThis(none);
        FHE.allow(none, msg.sender);
        p.refusals = none;

        emit PlanStarted(msg.sender, id, friend, payeeWait, changeWait);
        for (uint256 i; i < firstPayees.length; ++i) {
            _addPayee(id, firstPayees[i], uint64(block.timestamp));
        }
    }

    /// @notice Move money in. The owner must first make this contract an operator on the token.
    function deposit(externalEuint64 amount, bytes calldata proof) external nonReentrant withPlan {
        Plan storage p = _plans[msg.sender];
        euint64 asked = FHE.fromExternal(amount, proof);
        FHE.allowTransient(asked, address(token));
        // The token moves zero, without reverting, if the wallet is short. Only what arrived is counted.
        euint64 received = _fromToken(token.confidentialTransferFrom(msg.sender, address(this), asked));
        p.balance = _keep(FHE.add(p.balance, received), msg.sender);
        emit Deposited(msg.sender);
    }

    /// @notice Pay someone already on the list. Over the limit or over the balance, zero moves and only the owner can tell.
    function pay(address payee, externalEuint64 amount, bytes calldata proof) external nonReentrant withPlan {
        Plan storage p = _plans[msg.sender];
        uint64 readyAt = _payeeReadyAt[msg.sender][p.id][payee];
        if (readyAt == 0) revert PayeeNotFound();
        if (block.timestamp < readyAt) revert PayeeNotReady(readyAt);

        euint64 asked = FHE.fromExternal(amount, proof);
        euint64 left = _allowanceLeft(msg.sender, p.limit);
        ebool ok = FHE.and(FHE.le(asked, left), FHE.le(asked, p.balance));
        euint64 toSend = FHE.select(ok, asked, FHE.asEuint64(0));
        FHE.allowTransient(toSend, address(token));

        euint64 sent = _fromToken(token.confidentialTransfer(payee, toSend));
        p.balance = _keep(FHE.sub(p.balance, sent), msg.sender);
        p.lastSent = _keep(sent, msg.sender);
        _recordSpend(msg.sender, sent);

        euint32 refusals = FHE.add(p.refusals, FHE.select(ok, FHE.asEuint32(0), FHE.asEuint32(1)));
        FHE.allowThis(refusals);
        FHE.allow(refusals, msg.sender);
        p.refusals = refusals;
        emit PaymentAttempted(msg.sender, payee);
    }

    function addPayee(address payee) external withPlan {
        Plan storage p = _plans[msg.sender];
        _addPayee(p.id, payee, uint64(block.timestamp) + p.payeeWait);
    }

    function removePayee(address payee) external withPlan {
        _removePayee(msg.sender, payee);
    }

    /// @notice A lower limit applies now. A higher one applies after the wait. The chain cannot tell which it was.
    function setLimit(externalEuint64 newLimit, bytes calldata proof) external withPlan {
        Plan storage p = _plans[msg.sender];
        Pending storage q = _pending[msg.sender];
        euint64 wanted = _keep(FHE.fromExternal(newLimit, proof), msg.sender);
        p.limit = _keep(FHE.min(p.limit, wanted), msg.sender);
        q.limit = wanted;
        q.limitAt = _startWait(p, Change.Limit);
    }

    /// @notice Longer waits apply now. If either wait gets shorter, the whole change waits.
    function setWaits(uint32 payeeWait, uint32 changeWait) external withPlan {
        _checkWait(payeeWait);
        _checkWait(changeWait);
        Plan storage p = _plans[msg.sender];
        Pending storage q = _pending[msg.sender];
        if (payeeWait >= p.payeeWait && changeWait >= p.changeWait) {
            q.waitsAt = 0; // a stricter choice replaces any looser one still pending
            p.payeeWait = payeeWait;
            p.changeWait = changeWait;
            emit ChangeApplied(msg.sender, Change.Waits);
        } else {
            q.payeeWait = payeeWait;
            q.changeWait = changeWait;
            q.waitsAt = _startWait(p, Change.Waits);
        }
    }

    /// @notice Adding a first friend applies now. Replacing or removing one waits, and the current friend can refuse.
    function setFriend(address friend) external withPlan {
        if (friend == msg.sender) revert InvalidAddress();
        Plan storage p = _plans[msg.sender];
        if (p.friend == address(0)) {
            p.friend = friend;
            emit ChangeApplied(msg.sender, Change.Friend);
        } else {
            _pending[msg.sender].friend = friend;
            _pending[msg.sender].friendAt = _startWait(p, Change.Friend);
        }
    }

    /// @notice Ask for everything back. Always possible: the friend can add one more wait, never block it.
    function requestClose() external withPlan {
        Pending storage q = _pending[msg.sender];
        q.closeExtended = false;
        q.closeAt = _startWait(_plans[msg.sender], Change.Close);
    }

    function applyChange(Change change) external nonReentrant withPlan {
        Plan storage p = _plans[msg.sender];
        Pending storage q = _pending[msg.sender];
        uint64 readyAt = _readyAt(q, change);
        if (readyAt == 0) revert NothingPending();
        if (block.timestamp < readyAt) revert StillWaiting(readyAt);
        if (block.timestamp > uint256(readyAt) + USE_WITHIN) revert ChangeExpired(readyAt);
        _clear(q, change);

        if (change == Change.Limit) {
            p.limit = q.limit;
        } else if (change == Change.Waits) {
            p.payeeWait = q.payeeWait;
            p.changeWait = q.changeWait;
        } else if (change == Change.Friend) {
            p.friend = q.friend;
        } else {
            _close(p);
        }
        emit ChangeApplied(msg.sender, change);
    }

    function cancelChange(Change change) external withPlan {
        _cancel(msg.sender, change);
    }

    // ----------------------------------------------------------------- friend

    /// @notice The friend refuses a pending change. A close cannot be refused, see {askForMoreTime}.
    function refuseChange(address owner, Change change) external {
        _onlyFriend(owner);
        if (change == Change.Close) revert CloseCannotBeRefused();
        _cancel(owner, change);
    }

    /// @notice The friend refuses a new payee before it becomes payable.
    function refusePayee(address owner, address payee) external {
        _onlyFriend(owner);
        uint64 readyAt = _payeeReadyAt[owner][_plans[owner].id][payee];
        if (readyAt != 0 && block.timestamp >= readyAt) revert PayeeAlreadyReady();
        _removePayee(owner, payee);
    }

    function askForMoreTime(address owner) external {
        _onlyFriend(owner);
        Pending storage q = _pending[owner];
        if (q.closeAt == 0) revert NothingPending();
        if (block.timestamp >= q.closeAt) revert TooLate();
        if (q.closeExtended) revert AlreadyExtended();
        q.closeExtended = true;
        q.closeAt += _plans[owner].changeWait;
        emit CloseExtended(owner, q.closeAt);
    }

    // ------------------------------------------------------------------ views

    function planOf(address owner) external view returns (Plan memory) {
        return _plans[owner];
    }

    function pendingOf(address owner) external view returns (Pending memory) {
        return _pending[owner];
    }

    /// @return readyAt Zero if the payee is not on the current list.
    function payeeReadyAt(address owner, address payee) external view returns (uint64 readyAt) {
        return _payeeReadyAt[owner][_plans[owner].id][payee];
    }

    /// @notice Encrypted spending per day. Only entries from the last seven days count.
    function daysOf(address owner) external view returns (Day[WINDOW] memory) {
        return _days[owner];
    }

    // --------------------------------------------------------------- internal

    /// @dev Rolling window: today and the six days before it, so spending cannot double up at a week boundary.
    function _allowanceLeft(address owner, euint64 limit) private returns (euint64) {
        Day[WINDOW] storage d = _days[owner];
        uint64 today = uint64(block.timestamp / 1 days);
        euint64 spent;
        for (uint256 i; i < WINDOW; ++i) {
            if (d[i].number + WINDOW > today && FHE.isInitialized(d[i].spent)) {
                // Cannot overflow in practice: it would take 18 trillion dollars through one plan in a week.
                spent = FHE.isInitialized(spent) ? FHE.add(spent, d[i].spent) : d[i].spent;
            }
        }
        if (!FHE.isInitialized(spent)) return limit;
        // The limit may have been lowered below what was already spent, so stop at zero.
        return FHE.sub(limit, FHE.min(limit, spent));
    }

    function _recordSpend(address owner, euint64 sent) private {
        uint64 today = uint64(block.timestamp / 1 days);
        Day storage d = _days[owner][today % WINDOW];
        bool sameDay = d.number == today && FHE.isInitialized(d.spent);
        d.spent = _keep(sameDay ? FHE.add(d.spent, sent) : sent, owner);
        d.number = today;
    }

    /// @dev Days are kept, so closing and reopening does not reset the weekly allowance.
    function _close(Plan storage p) private {
        euint64 all = p.balance;
        p.active = false;
        p.friend = address(0);
        delete _pending[msg.sender];
        FHE.allowTransient(all, address(token));
        euint64 sent = _fromToken(token.confidentialTransfer(msg.sender, all));
        p.balance = _keep(FHE.sub(all, sent), msg.sender);
        p.lastSent = _keep(sent, msg.sender);
    }

    function _addPayee(uint32 id, address payee, uint64 readyAt) private {
        if (payee == address(0) || payee == address(this) || payee == address(token)) revert InvalidAddress();
        if (_payeeReadyAt[msg.sender][id][payee] != 0) revert PayeeAlreadyAdded();
        _payeeReadyAt[msg.sender][id][payee] = readyAt;
        emit PayeeAdded(msg.sender, payee, readyAt);
    }

    function _removePayee(address owner, address payee) private {
        uint32 id = _plans[owner].id;
        if (_payeeReadyAt[owner][id][payee] == 0) revert PayeeNotFound();
        delete _payeeReadyAt[owner][id][payee];
        emit PayeeRemoved(owner, payee, msg.sender);
    }

    function _startWait(Plan storage p, Change change) private returns (uint64 readyAt) {
        readyAt = uint64(block.timestamp) + p.changeWait;
        emit ChangeRequested(msg.sender, change, readyAt);
    }

    function _cancel(address owner, Change change) private {
        Pending storage q = _pending[owner];
        if (_readyAt(q, change) == 0) revert NothingPending();
        _clear(q, change);
        emit ChangeCancelled(owner, change, msg.sender);
    }

    function _readyAt(Pending storage q, Change change) private view returns (uint64) {
        if (change == Change.Limit) return q.limitAt;
        if (change == Change.Waits) return q.waitsAt;
        if (change == Change.Friend) return q.friendAt;
        return q.closeAt;
    }

    function _clear(Pending storage q, Change change) private {
        if (change == Change.Limit) q.limitAt = 0;
        else if (change == Change.Waits) q.waitsAt = 0;
        else if (change == Change.Friend) q.friendAt = 0;
        else q.closeAt = 0;
    }

    function _onlyFriend(address owner) private view {
        Plan storage p = _plans[owner];
        if (!p.active || p.friend != msg.sender) revert NotTheFriend();
    }

    function _checkWait(uint32 wait) private view {
        if (wait < minWait || wait > MAX_WAIT) revert WaitOutOfRange();
    }

    /// @dev Never compute on a handle the token itself has no right to: it could be someone else's secret.
    function _fromToken(euint64 handle) private view returns (euint64) {
        if (!FHE.isAllowed(handle, address(token))) revert UntrustedHandle();
        return handle;
    }

    function _keep(euint64 value, address owner) private returns (euint64) {
        FHE.allowThis(value);
        FHE.allow(value, owner);
        return value;
    }
}
