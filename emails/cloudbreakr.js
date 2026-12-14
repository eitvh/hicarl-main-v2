const url='https://cloudbreakr.hicarl.dev/'
const subject='You’re invited to hicarl. × cloudbreakr workspace'
const site='https://www.hicarl.dev'


export function invitation(email,role,duration='forever',deadline,start,end){
  const period=new Map([['week','1 week'],['month','1 month'],['quarter','3 months'],['year','1 year']]).get(duration)
    || (/^[1-9][0-9]{0,3}$/.test(duration)?duration+(duration==='1'?' day':' days'):null)
  const date=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'Asia/Kuala_Lumpur'})
  const term=duration==='custom'
    ?'Access runs from '+date.format(new Date(start))+' through '+date.format(new Date(Date.parse(end)-1))+' (Malaysia time).'
    :period?'Access lasts '+period+' from sign-in.':'Access has no scheduled end date.'
  const expiry=deadline?' by '+new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(deadline))+' MYT':' within 7 days'
  const account=email.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const level=role==='admin'?'Admin':'Member'
  const permissions=role==='admin'?'Full Cloudbreakr access, including managing and creating manual jobs.':'View monitoring and use your own Personal Library. You cannot manage or create jobs.'
  const description=permissions+' '+term+' Sign in with Google'+expiry+' to accept.'
  const text=`${subject}\n\n${level} access · ${description}\n\nSign in with your Google account (${email}) to join the workspace.\n${url}\n\nIf you weren’t expecting this invitation, you can ignore it.`
  const html=render({level,description,account,mailto:encodeURIComponent(email).replace('%40','@')})
  return {subject,html,text}
}

// The public fallback never receives a member address, role or session token.
export function browserInvitation(){
  return render({level:'Workspace',description:'Sign in within 7 days with the invited Google account. Ask your administrator to resend expired invitations.'})
}

function render({level,description,account,mailto}){
  // Use a new image URL for inbox proxies that cached the pre-deployment 404s.
  const image=name=>account?`${site}/${name}.png?v=2`:`/${name}.png`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">
<meta name="robots" content="noindex,nofollow">
<title>${subject}</title>
${account?'':'<link rel="icon" href="/hicarl-cloudbreakr.svg?v=2">'}
<style>
/* Inline styles are the dark fallback for inboxes without theme support. */
@media (prefers-color-scheme:light){
  body,.outer{background:#f5f0e9!important}
  .card{background:#fffcf8!important;border-color:#e6dacf!important}
  .card,.card h1,.card strong,.card .account-name{color:#2c2622!important}
  .accent,.card h1 em{color:#b75300!important}
  .subtle,.card p,.account-label,.access-copy{color:#65574d!important}
  .pass{background:#fffaf3!important;border-color:#e6d1b7!important}
  .access{background-color:#faead3!important}
  .access-title{color:#703704!important}
  .account{border-color:#d5b999!important}
  .key-art img{filter:brightness(.66) sepia(1) saturate(3)}
}

/* Mobile Gmail can invert text and solid colors while leaving gradients unchanged. */
@media only screen and (min-width:601px){
  .access{background-image:linear-gradient(115deg,#393027,#2d2927 75%,#403327)}
  .join{background-image:linear-gradient(110deg,#ffca47,#ff9425)}
}
@media only screen and (min-width:601px) and (prefers-color-scheme:light){
  .access{background-image:linear-gradient(115deg,#fff1dc,#f9e6ce)}
}

@media only screen and (max-width:480px){
  .shell{padding:16px 8px!important}
  .content{padding:22px 16px 26px!important}
  .pass-row{padding:14px!important}
  .key-art,.key-art img{width:64px!important;height:auto!important}
  .account-logo{width:38px!important}
  .account-logo img{width:29px!important;height:29px!important}
  .account-name{font-size:13px!important}
}
</style></head>
<body style="margin:0;background:#111113;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Join hicarl. × cloudbreakr with your invited Google account.</div>
<table class="outer" role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#111113">
<tr><td class="shell" align="center" style="padding:24px 12px">
${account?`<div class="subtle" style="margin:0 0 16px;font:12px/1.5 Arial,sans-serif;color:#b2afb6">Trouble viewing this email? &nbsp;<a class="accent" href="${site}/invitation" style="color:#ffbb33;text-decoration:underline">View in browser</a></div>`:''}
<table class="card" role="presentation" width="560" cellpadding="0" cellspacing="0" bgcolor="#1d1d20" style="width:100%;max-width:560px;border:1px solid #39393e;border-radius:24px;color:#f6f5f7">
<tr><td style="padding:28px 6% 12px;font:bold 20px Arial,sans-serif;letter-spacing:-1px">
<span>hicarl<span style="color:#ffbd3b">.</span></span>
<span style="color:#aaa8ac;font-size:15px">&nbsp; × &nbsp;</span>
<img src="${image('cloudbreakr-symbol')}" alt="" width="23" height="23" style="vertical-align:middle"> cloudbreakr
</td></tr>
<tr><td><img src="${image('invite-ribbons')}" width="560" alt="" style="display:block;width:100%;height:auto"></td></tr>
<tr><td class="content" style="padding:28px 6% 32px">
<h1 style="margin:0;color:#f6f5f7;font:bold 36px/1.15 Arial,sans-serif;letter-spacing:-1.6px">You’re <em style="color:#ffbb33;font-family:Georgia,serif">invited.</em></h1>
<p style="font:16px/1.5 Arial,sans-serif;color:#c7c4c9;margin:9px 0 22px;text-wrap:balance">${account?'Sign in with the account below to join your team.':'Sign in with Google to join your team.'}</p>
<table class="pass" role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#252528" style="border:1px solid #454143;border-radius:19px">
<tr><td class="pass-row access" bgcolor="#342e28" style="padding:15px 20px;background-color:#342e28;border-radius:18px 18px 0 0">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td class="access-copy" style="font:14px/1.45 Arial,sans-serif;color:#ded7d0;padding-right:8px">
<div class="access-title" style="font:bold 19px/1.3 Arial,sans-serif;letter-spacing:-.5px;color:#ffca65;margin-bottom:4px">${level} access</div>
${description}
</td><td class="key-art" width="98" align="right"><img src="${image('invite-key')}" width="98" height="76" alt="" style="display:block"></td></tr></table>
</td></tr>
<tr><td class="pass-row account" style="padding:17px 20px;border-top:1px dashed #5c5146">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed"><tr>
<td class="account-logo" width="48"><img src="${image('invite-google')}" width="36" height="36" alt="" style="display:block"></td>
<td class="account-label" style="font:13px/1.55 Arial,sans-serif;color:#c4c0c6">
${account?`Invited Google account<br><a class="account-name" href="mailto:${mailto}" style="color:#f6f5f7;text-decoration:none!important;font-size:15px;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">${account}</a>`:'<strong style="font-size:15px;color:#f6f5f7">Google sign-in</strong><br>Only invited accounts can join.'}
</td></tr></table></td></tr>
</table>
<div align="center" style="margin-top:20px">
<a class="join" href="${url}" style="display:block;padding:15px 16px;background-color:#ffb52b;border:1px solid #ffb437;border-radius:14px;color:#25190c;text-align:center;text-decoration:none;font:bold 16px/20px Arial,sans-serif">Join workspace</a>
</div>
</td></tr></table>
<p class="subtle" style="font:12px/1.5 Arial,sans-serif;color:#b2afb6;margin:18px 0 0">${account?'If you weren’t expecting this invitation, you can ignore it.':'Need access? Contact your workspace admin.'}</p>
</td></tr></table></body></html>`
}
