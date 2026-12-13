export async function hasWorkspaceAccess(client,claims){
  if(claims?.app_metadata?.provider!=='google')return false
  if(claims.workspace_owner===true)return true
  if(!claims.workspace_backup)return false
  const {data,error}=await client.rpc('hicarl_backup_active')
  if(error)throw error
  return data===true
}

export async function workspaceClient(){
  const url=import.meta.env.VITE_SUPABASE_URL
  const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if(!url||!key?.startsWith('sb_publishable_'))throw new Error('Missing Supabase config')
  const {createClient}=await import('@supabase/supabase-js')
  return createClient(url,key,{auth:{
    flowType:'pkce',storage:sessionStorage,detectSessionInUrl:false
  }})
}
