// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FHE, externalEuint64, euint64, euint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MoneyLock} from "../src/MoneyLock.sol";

contract TestToken is ERC7984, ZamaMultiChainConfig {
    constructor() ERC7984("Test", "T", "") {}
    function mint(address to, uint64 n) external { _mint(to, FHE.asEuint64(n)); }
}

/// Returns a handle it was never given, trying to make the lock treat a stranger's secret as money received.
contract HandleThief is ZamaMultiChainConfig {
    euint64 public stolen;
    function aim(euint64 h) external { stolen = h; }
    function confidentialTransferFrom(address, address, euint64) external view returns (euint64) { return stolen; }
}

contract ReentrantToken is ZamaMultiChainConfig {
    MoneyLock public lock; bytes public blocked;
    function set(MoneyLock l) external { lock = l; }
    function confidentialTransferFrom(address, address, euint64 a) external returns (euint64) {
        (bool ok, bytes memory e) = address(lock).call(abi.encodeCall(lock.applyChange, (MoneyLock.Change.Close)));
        require(!ok); blocked = e;
        return a;
    }
}

abstract contract Base is TestFhevm {
    TestToken t; MoneyLock lock;
    address owner; uint256 ownerKey; address friend; uint256 friendKey; address thief; uint256 thiefKey;
    address shop = makeAddr("shop"); address casino = makeAddr("casino");
    uint32 constant W = 2 days; uint32 constant C = 3 days;

    function setUp() public virtual override {
        vm.warp(1_800_000_000);
        (owner, ownerKey) = makeAddrAndKey("owner"); (friend, friendKey) = makeAddrAndKey("friend"); (thief, thiefKey) = makeAddrAndKey("thief");
        t = new TestToken(); lock = new MoneyLock(IERC7984(address(t)), 60);
        t.mint(owner, 1000);
        vm.prank(owner); t.setOperator(address(lock), type(uint48).max);
        _start(100); _deposit(500);
    }
    function _start(uint64 lim) internal {
        address[] memory a = new address[](2); a[0] = shop; a[1] = owner;
        (externalEuint64 v, bytes memory p) = encryptUint64(lim, address(lock), owner);
        vm.prank(owner); lock.startPlan(v, p, W, C, friend, a);
    }
    function _deposit(uint64 n) internal {
        resetHCU();
        (externalEuint64 v, bytes memory p) = encryptUint64(n, address(lock), owner);
        vm.prank(owner); lock.deposit(v, p);
    }
    function _pay(address to, uint64 n) internal returns (uint64) {
        (externalEuint64 v, bytes memory p) = encryptUint64(n, address(lock), owner);
        resetHCU(); vm.prank(owner); lock.pay(to, v, p);
        return _o(lock.planOf(owner).lastSent);
    }
    function _limit(uint64 n) internal {
        resetHCU();
        (externalEuint64 v, bytes memory p) = encryptUint64(n, address(lock), owner);
        vm.prank(owner); lock.setLimit(v, p);
    }
    function _apply(MoneyLock.Change c) internal { vm.prank(owner); lock.applyChange(c); }
    function _o(euint64 h) internal returns (uint64) { return decrypt(h, address(lock), ownerKey); }
    function _bal() internal returns (uint64) { return _o(lock.planOf(owner).balance); }
    function _tok(address who, uint256 key) internal returns (uint64) { return decrypt(t.confidentialBalanceOf(who), address(t), key); }
    function _refusals() internal returns (uint32) { return decrypt(lock.planOf(owner).refusals, address(lock), ownerKey); }
    function readAs(euint64 h, uint256 k) external returns (uint64) { return decrypt(h, address(lock), k); }
}

contract MoneyLockTest is Base {
    // ------- the promise
    function test_overLimitMovesNothingAndIsCounted() public {
        assertEq(_pay(shop, 60), 60); assertEq(_pay(shop, 41), 0); assertEq(_pay(shop, 40), 40);
        assertEq(_bal(), 400); assertEq(_refusals(), 1);
    }
    function testFuzz_oneWeekNeverExceedsLimit(uint64 a, uint64 b, uint64 c, uint32 gap) public {
        a = uint64(bound(a, 0, 130)); b = uint64(bound(b, 0, 130)); c = uint64(bound(c, 0, 130)); gap = uint32(bound(gap, 0, 3 days - 1));
        uint256 s = _pay(shop, a); skip(gap); s += _pay(shop, b); skip(gap); s += _pay(shop, c);
        assertLe(s, 100); assertEq(_bal(), 500 - s);
    }
    function testFuzz_hugeAmountsDoNotWrap(uint64 n) public { n = uint64(bound(n, 101, type(uint64).max)); assertEq(_pay(shop, n), 0); assertEq(_bal(), 500); }
    function test_overBalanceRefused() public { _limit(10_000); skip(C); _apply(MoneyLock.Change.Limit); assertEq(_pay(shop, 501), 0); assertEq(_pay(shop, 500), 500); assertEq(_bal(), 0); }
    function test_allowanceReturnsAfterSevenDays() public { _pay(shop, 100); skip(7 days); assertEq(_pay(shop, 100), 100); }

    // ------- 2am: every way round the rules
    function test_attack_payNewPayeeNow() public {
        vm.prank(owner); lock.addPayee(casino);
        (externalEuint64 v, bytes memory p) = encryptUint64(1, address(lock), owner);
        vm.expectRevert(abi.encodeWithSelector(MoneyLock.PayeeNotReady.selector, uint64(block.timestamp) + W));
        vm.prank(owner); lock.pay(casino, v, p);
        skip(W); assertEq(_pay(casino, 1), 1);
    }
    function test_attack_weekBoundaryDoubleSpend() public {
        vm.warp((block.timestamp / 7 days + 1) * 7 days - 1); assertEq(_pay(shop, 100), 100);
        skip(2); assertEq(_pay(shop, 1), 0); skip(5 days); assertEq(_pay(shop, 1), 0);
    }
    function test_attack_raiseLimitNow() public {
        _limit(500); assertEq(_pay(shop, 101), 0);
        vm.expectPartialRevert(MoneyLock.StillWaiting.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Limit);
        skip(C); _apply(MoneyLock.Change.Limit); assertEq(_pay(shop, 101), 101);
    }
    function test_lowerLimitIsInstant() public { _pay(shop, 50); _limit(30); assertEq(_pay(shop, 1), 0); }
    function test_attack_keepRaiseArmed() public {
        _limit(500); skip(uint256(C) + 2 days + 1);
        vm.expectPartialRevert(MoneyLock.ChangeExpired.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Limit);
    }
    function test_attack_keepCloseArmed() public {
        vm.prank(owner); lock.requestClose(); skip(uint256(C) + 2 days + 1);
        vm.expectPartialRevert(MoneyLock.ChangeExpired.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Close);
    }
    function test_attack_shortenWaitThenRush() public {
        vm.startPrank(owner); lock.setWaits(60, 60); lock.requestClose(); vm.stopPrank();
        skip(C - 1); vm.expectPartialRevert(MoneyLock.StillWaiting.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Close);
    }
    function test_attack_restartPlanToTrustCasino() public {
        address[] memory a = new address[](1); a[0] = casino;
        (externalEuint64 v, bytes memory p) = encryptUint64(9999, address(lock), owner);
        vm.expectRevert(MoneyLock.PlanAlreadyActive.selector); vm.prank(owner); lock.startPlan(v, p, 60, 60, address(0), a);
    }
    function test_attack_removeFriendNow() public {
        vm.prank(owner); lock.setFriend(address(0)); assertEq(lock.planOf(owner).friend, friend);
        vm.prank(friend); lock.refuseChange(owner, MoneyLock.Change.Friend);
        skip(C); vm.expectRevert(MoneyLock.NothingPending.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Friend);
    }
    function test_stricterWaitsReplaceLooserPending() public {
        vm.startPrank(owner); lock.setWaits(60, 60); lock.setWaits(W, 10 days); vm.stopPrank(); skip(C);
        vm.expectRevert(MoneyLock.NothingPending.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Waits);
    }

    // ------- the way out
    function test_friendCanDelayCloseOnceNeverBlock() public {
        vm.prank(owner); lock.requestClose(); vm.prank(friend); lock.askForMoreTime(owner);
        vm.expectRevert(MoneyLock.AlreadyExtended.selector); vm.prank(friend); lock.askForMoreTime(owner);
        vm.expectRevert(MoneyLock.CloseCannotBeRefused.selector); vm.prank(friend); lock.refuseChange(owner, MoneyLock.Change.Close);
        skip(C); vm.expectPartialRevert(MoneyLock.StillWaiting.selector); vm.prank(owner); lock.applyChange(MoneyLock.Change.Close);
        skip(C); _apply(MoneyLock.Change.Close); assertEq(_tok(owner, ownerKey), 1000); assertEq(_bal(), 0);
    }
    function test_reopenKeepsNoOldPayeesAndNoFreshAllowance() public {
        vm.prank(owner); lock.addPayee(casino); _pay(shop, 100);
        vm.prank(owner); lock.requestClose(); skip(C); _apply(MoneyLock.Change.Close);
        _start(100); _deposit(300);
        assertEq(lock.payeeReadyAt(owner, casino), 0); assertEq(_pay(shop, 1), 0);
    }

    // ------- other people
    function test_attack_strangerAndFriendCannotRead() public {
        _pay(shop, 10); MoneyLock.Plan memory p = lock.planOf(owner);
        euint64[3] memory hs = [p.balance, p.limit, p.lastSent];
        for (uint256 i; i < 3; ++i) {
            vm.expectRevert(); this.readAs(hs[i], friendKey);
            vm.expectRevert(); this.readAs(hs[i], thiefKey);
        }
    }
    function test_attack_stolenInput() public {
        t.mint(thief, 10); (externalEuint64 v, bytes memory p) = encryptUint64(50, address(lock), owner);
        address[] memory a = new address[](0);
        vm.expectRevert(); vm.prank(thief); lock.startPlan(v, p, W, C, address(0), a);
    }
    function test_attack_strangerActs() public {
        vm.startPrank(thief);
        vm.expectRevert(MoneyLock.NoActivePlan.selector); lock.requestClose();
        vm.expectRevert(MoneyLock.NotTheFriend.selector); lock.refusePayee(owner, shop);
        vm.expectRevert(MoneyLock.NotTheFriend.selector); lock.askForMoreTime(owner);
        vm.expectRevert(MoneyLock.NotTheFriend.selector); lock.refuseChange(owner, MoneyLock.Change.Limit);
        vm.stopPrank();
    }
    function test_friendRefusesNewPayeeButNotOldOnes() public {
        vm.prank(owner); lock.addPayee(casino); vm.prank(friend); lock.refusePayee(owner, casino); assertEq(lock.payeeReadyAt(owner, casino), 0);
        vm.expectRevert(MoneyLock.PayeeAlreadyReady.selector); vm.prank(friend); lock.refusePayee(owner, shop);
    }
    function test_depositMoreThanWalletCountsOnlyWhatArrived() public { _deposit(501); assertEq(_bal(), 500); _deposit(500); assertEq(_bal(), 1000); }

    function _planOn(address token) internal returns (MoneyLock l) {
        l = new MoneyLock(IERC7984(token), 60); address[] memory a = new address[](0);
        (externalEuint64 v, bytes memory p) = encryptUint64(100, address(l), owner);
        vm.prank(owner); l.startPlan(v, p, W, C, address(0), a);
    }
    function test_attack_tokenReturnsForeignSecret() public {
        HandleThief h = new HandleThief(); h.aim(lock.planOf(owner).balance); MoneyLock l = _planOn(address(h));
        (externalEuint64 v, bytes memory p) = encryptUint64(1, address(l), owner);
        vm.expectRevert(MoneyLock.UntrustedHandle.selector); vm.prank(owner); l.deposit(v, p);
    }
    function test_attack_reentrancy() public {
        ReentrantToken r = new ReentrantToken(); MoneyLock l = _planOn(address(r)); r.set(l);
        (externalEuint64 v, bytes memory p) = encryptUint64(1, address(l), owner);
        vm.prank(owner); l.deposit(v, p);
        assertEq(bytes4(r.blocked()), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }
    function test_refusedAndAcceptedLookTheSame() public {
        uint256 id = vm.snapshotState(); uint256 a = _gasOf(50); uint256 la = vm.getRecordedLogs().length;
        vm.revertToState(id); uint256 b = _gasOf(500); uint256 lb = vm.getRecordedLogs().length;
        assertEq(la, lb); assertApproxEqAbs(a, b, 300); // calldata zero bytes only
    }
    function _gasOf(uint64 n) internal returns (uint256 g) {
        (externalEuint64 v, bytes memory p) = encryptUint64(n, address(lock), owner);
        vm.recordLogs(); vm.prank(owner); g = gasleft(); lock.pay(shop, v, p); g -= gasleft();
    }
    /// Forge runs a whole test as one transaction, so per-handle depth piles up across payments and is not a true reading.
    /// Depth can never exceed the total of one call, so a total under the 5M depth cap proves both limits hold.
    function test_worstCaseCost() public {
        disableHCUDepthLimit();
        for (uint256 i; i < 9; ++i) {
            (externalEuint64 v, bytes memory p) = encryptUint64(1, address(lock), owner);
            resetHCU(); vm.prank(owner); lock.pay(shop, v, p);
            assertLt(lastHCU().transaction, 3_000_000);
            skip(1 days);
        }
    }
}

/// Random actions by the owner, friend and a stranger.
abstract contract Actor is Base {
    uint256 public paidOut; uint64[] public at; uint64[] public amt; uint256 public returned;
    function pay(uint64 n) external { n = uint64(bound(n, 0, 200)); if (!lock.planOf(owner).active) return; uint64 s = _pay(shop, n); paidOut += s; at.push(uint64(block.timestamp)); amt.push(s); }
    function limit(uint64 n) external { if (!lock.planOf(owner).active) return; _limit(uint64(bound(n, 0, 100))); }
    function put(uint64 n) external { if (!lock.planOf(owner).active) return; _deposit(uint64(bound(n, 0, 300))); }
    function wait_(uint32 s) external { skip(bound(s, 1, 2 days)); }
    function use(uint8 c) external { resetHCU(); vm.prank(owner); try lock.applyChange(MoneyLock.Change(c % 4)) {} catch {} }
    function close() external { vm.prank(owner); try lock.requestClose() {} catch {} }
    function meddle(uint8 c) external { vm.prank(friend); try lock.refuseChange(owner, MoneyLock.Change(c % 4)) {} catch {} vm.prank(thief); try lock.requestClose() {} catch {} }
    function reopen() external { if (!lock.planOf(owner).active) _start(100); }
    function sums() external returns (uint64 inLock, uint64 recorded, uint64 wallet) { inLock = decryptAny(t.confidentialBalanceOf(address(lock))); recorded = _bal(); wallet = _tok(owner, ownerKey); }
    function decryptAny(euint64 h) internal returns (uint64) { return plaintextOf(h); }
    function worstWeek() external view returns (uint256 w) { for (uint256 i; i < at.length; ++i) { uint256 s; for (uint256 j = i; j < at.length && at[j] < at[i] + 6 days; ++j) s += amt[j]; if (s > w) w = s; } }
}

contract MoneyLockInvariants is Actor {
    function setUp() public override { super.setUp(); targetContract(address(this));
        bytes4[] memory f = new bytes4[](8);
        f[0]=this.pay.selector; f[1]=this.limit.selector; f[2]=this.put.selector; f[3]=this.wait_.selector; f[4]=this.use.selector; f[5]=this.close.selector; f[6]=this.meddle.selector; f[7]=this.reopen.selector;
        targetSelector(FuzzSelector(address(this), f)); }
    /// forge-config: default.invariant.runs = 40
    /// forge-config: default.invariant.depth = 40
    /// forge-config: default.invariant.fail-on-revert = true
    function invariant_moneyIsConservedAndWeekHolds() public {
        (uint64 inLock, uint64 recorded, uint64 wallet) = this.sums();
        assertEq(inLock, recorded, "lock holds exactly what it says");
        assertEq(uint256(recorded) + wallet + paidOut, 1000, "nothing lost or created");
        assertLe(this.worstWeek(), 100, "week never over limit");
    }
}
