import {defineConfig,loadEnv} from 'vite'
import {handleGoogle} from './api/google.js'
import {handleInvite} from './api/invite.js'
import {browserInvitation} from './emails/cloudbreakr.js'

// Vite doesn't run Vercel functions. Keep credentials in the local Node server.
function installInviteRoute(server){
  server.middlewares.use('/invitation',(req,res,next)=>{
    if(req.url!=='/'||req.method!=='GET')return next()
    res.setHeader('Content-Type','text/html; charset=utf-8')
    res.end(browserInvitation())
  })
  const {envDir,mode}=server.config
  const env=loadEnv(mode,envDir,['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','VITE_SUPABASE_','RESEND_API_KEY','INVITE_FROM'])
  function route(path,handler){
    server.middlewares.use(path,async(req,res,next)=>{
      if(req.url!=='/')return next()
      if(req.method==='POST'){
        let raw=''
        try{
          req.setEncoding('utf8')
          for await(const chunk of req){
            raw+=chunk
            if(raw.length>4096){res.writeHead(413).end();return}
          }
          req.body=JSON.parse(raw||'{}')
        }catch{
          res.writeHead(400).end()
          return
        }
      }
      res.status=code=>{res.statusCode=code;return res}
      res.json=value=>{
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify(value))
      }
      await handler(req,res,env)
    })
  }
  route('/api/invite',handleInvite)
  route('/api/google',(req,res,config)=>handleGoogle(req,res,config,true))
}

export default defineConfig({
  plugins:[{
    name:'workspace-invitations',
    generateBundle(){
      this.emitFile({type:'asset',fileName:'invitation.html',source:browserInvitation()})
    },
    configureServer:installInviteRoute,
    configurePreviewServer:installInviteRoute
  }],
  build:{
    rollupOptions:{
      input:['index.html','privacy.html','terms.html','admin.html']
    }
  }
})
