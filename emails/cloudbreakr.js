const url='https://cloudbreakr.hicarl.dev/'
const subject='You’re invited to hicarl. × cloudbreakr'

export function invitation(email,role){
  const account=email.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const level=role==='admin'?'Admin':'Member'
  const description=role==='admin'?'View the dashboard and run manual jobs.':'View the dashboard.'
  const text=`${subject}\n\n${level} access · ${description}\n\nJoin the workspace at ${url} and sign in with Google using ${email}.\n\nIf you weren’t expecting this invitation, you can ignore it.`
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${subject}</title></head>
<body style="margin:0;background:#101d20;font-family:Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Your ${level} access is ready. Sign in with your invited Google account.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#101d20">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" bgcolor="#17282b" style="width:100%;max-width:560px;border:1px solid #405254;border-radius:24px;color:#faf6e9">
<tr><td style="padding:28px 6% 12px;font:bold 20px Arial,sans-serif;letter-spacing:-1px">
<span style="color:#faf6e9">hicarl<span style="color:#ffbd3b">.</span></span>
<span style="color:#afbfba;font-size:15px">&nbsp; × &nbsp;</span>
<img src="https://hicarl.dev/cloudbreakr-symbol.png" alt="" width="23" height="23" style="vertical-align:middle"> cloudbreakr
</td></tr>
<tr><td><img src="https://hicarl.dev/invite-forest.jpg" width="560" alt="" style="display:block;width:100%;height:auto"></td></tr>
<tr><td style="padding:30px 6% 32px">
<h1 style="margin:0;color:#faf6e9;font:bold 36px/1.15 Arial,sans-serif;letter-spacing:-1.6px">You’re <em style="color:#c7e3bc;font-family:Georgia,serif">invited.</em></h1>
<p style="font:16px/1.55 Arial,sans-serif;color:#c2cdc6;margin:14px 0 22px">Join the Cloudbreakr workspace with your Google account.<br><strong style="color:#faf6e9;overflow-wrap:anywhere">${account}</strong></p>
<div style="padding:15px 18px;background:#233638;border:1px solid #405254;border-radius:14px;font:14px/1.6 Arial,sans-serif;color:#c2cdc6"><strong style="color:#c7e3bc">${level} access</strong><br>${description}</div>
<p style="margin:24px 0 18px;text-align:center"><a href="${url}" style="display:block;background:#c7e3bc;color:#193028;border:14px solid #c7e3bc;border-radius:32px;text-decoration:none;font:bold 16px Arial,sans-serif">Join workspace</a></p>
<div style="text-align:center;font:13px Arial,sans-serif"><a style="color:#c2cdc6" href="${url}">cloudbreakr.hicarl.dev</a></div>
</td></tr></table>
<p style="font:12px/1.5 Arial,sans-serif;color:#a8bab5;margin:18px 0 0">If you weren’t expecting this invitation, you can ignore it.</p>
</td></tr></table></body></html>`
  return {subject,html,text}
}
