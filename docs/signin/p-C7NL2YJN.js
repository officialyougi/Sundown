import{d as R,f as U,k as W,m as E,n as H}from"./p-AGKYEB4Z.js";import{a as T}from"./p-O5GDMAXF.js";import"./p-GG64X4VR.js";import{h as _}from"./p-L5E74O4V.js";import{d as o}from"./p-VDXKYQRX.js";import"./p-35NI3UF2.js";import{b as I}from"./p-VJA6MZLU.js";import{i as N}from"./p-GJL6WXWF.js";import"./p-HKIQFRLX.js";import"./p-ULWOYD6Q.js";import"./p-Q5ZILXKQ.js";import"./p-AWFIU3MA.js";import"./p-B4FK7VB4.js";import"./p-HOHM5UQB.js";import"./p-BPDAWPYB.js";import"./p-N2VZX2CJ.js";import"./p-UEXVPHBU.js";import"./p-SSQ5ZPJA.js";import{a as S,b as n}from"./p-6QRJFLST.js";import"./p-VSVM5BF5.js";import"./p-57FTN4KE.js";import"./p-A4FDAQIC.js";import"./p-NXPRZYMC.js";import"./p-72UI5XOT.js";import"./p-WP73TQ7K.js";import"./p-XDCBXDO7.js";import{j as P}from"./p-DOD3OCEW.js";import"./p-D2XCB7WK.js";import"./p-6DPP3BPS.js";import{Za as x,gb as A,rb as C,tb as k}from"./p-J4FSMHM6.js";import"./p-BTZCOCP3.js";import{a as Y,b as q}from"./p-TX5ZWTYE.js";import"./p-KNSZ4WAF.js";import"./p-NA4EKBYU.js";import"./p-QLKEXKZO.js";import"./p-PB2YT2Q6.js";import"./p-YVIEUSAE.js";import"./p-SRH5QWIY.js";import"./p-7DW5CMGL.js";import{e as b}from"./p-KU6CPBL7.js";var e=b(q(),1);var a=b(Y(),1);var ne={component:()=>{let[s,m]=(0,a.useState)(!0),{authenticated:p,user:O}=k(),{walletProxy:u,closePrivyModal:y,createAnalyticsEvent:v,client:V}=x(),{navigate:$,data:j,onUserCloseViaDialogOrKeybindRef:F}=C(),[l,z]=(0,a.useState)(void 0),[f,d]=(0,a.useState)(""),[c,w]=(0,a.useState)(!1),{entropyId:h,entropyIdVerifier:B,onCompleteNavigateTo:g,onSuccess:D,onFailure:K}=j.recoverWallet,i=(r="User exited before their wallet could be recovered")=>{y({shouldCallAuthOnSuccess:!1}),K(typeof r=="string"?new P(r):r)};return F.current=i,(0,a.useEffect)((()=>{if(!p)return i("User must be authenticated and have a Privy wallet before it can be recovered")}),[p]),(0,e.jsxs)(o,{children:[(0,e.jsx)(o.Header,{icon:T,title:"Enter your password",subtitle:"Please provision your account on this new device. To continue, enter your recovery password.",showClose:!0,onClose:i}),(0,e.jsx)(o.Body,{children:(0,e.jsx)(G,{children:(0,e.jsxs)("div",{children:[(0,e.jsxs)(U,{children:[(0,e.jsx)(R,{type:s?"password":"text",onChange:r=>(t=>{t&&z(t)})(r.target.value),disabled:c,style:{paddingRight:"2.3rem"}}),(0,e.jsx)(W,{style:{right:"0.75rem"},children:s?(0,e.jsx)(E,{onClick:()=>m(!1)}):(0,e.jsx)(H,{onClick:()=>m(!0)})})]}),!!f&&(0,e.jsx)(J,{children:f})]})})}),(0,e.jsxs)(o.Footer,{children:[(0,e.jsx)(o.HelpText,{children:(0,e.jsxs)(_,{children:[(0,e.jsx)("h4",{children:"Why is this necessary?"}),(0,e.jsx)("p",{children:"You previously set a password for this wallet. This helps ensure only you can access it"})]})}),(0,e.jsx)(o.Actions,{children:(0,e.jsx)(L,{loading:c||!u,disabled:!l,onClick:async()=>{w(!0);let r=await V.getAccessToken(),t=A(O,h);if(!r||!t||l===null)return i("User must be authenticated and have a Privy wallet before it can be recovered");try{v({eventName:"embedded_wallet_recovery_started",payload:{walletAddress:t.address}}),await u?.recover({accessToken:r,entropyId:h,entropyIdVerifier:B,recoveryPassword:l}),d(""),g?$(g):y({shouldCallAuthOnSuccess:!1}),D?.(t),v({eventName:"embedded_wallet_recovery_completed",payload:{walletAddress:t.address}})}catch(M){N(M)?d("Invalid recovery password, please try again."):d("An error has occurred, please try again.")}finally{w(!1)}},$hideAnimations:!h&&c,children:"Recover your account"})}),(0,e.jsx)(o.Watermark,{})]})]})}},G=n.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`,J=n.div`
  line-height: 20px;
  height: 20px;
  font-size: 13px;
  color: var(--privy-color-error);
  text-align: left;
  margin-top: 0.5rem;
`,L=n(I)`
  ${({$hideAnimations:s})=>s&&S`
      && {
        /* Remove animations because the recoverWallet task on the iframe partially
           blocks the renderer, so the animation stutters and doesn't look good */
        transition: none;
      }
    `}
`;export{ne as PasswordRecoveryScreen,ne as default};
