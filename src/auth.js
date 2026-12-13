export async function workspaceClient(){
  const url=import.meta.env.VITE_SUPABASE_URL
  const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!url||!key?.startsWith('sb_publishable_'))throw new Error('Missing Supabase config')
  const {createClient}=await import('@supabase/supabase-js')
  return createClient(url,key,{auth:{
    flowType:'pkce',storage:sessionStorage,detectSessionInUrl:false
  }})
}
