export const folders = {
  hicarl: ['avatars', 'assets', 'documents'],
  cloudbreakr: ['avatars', 'attachments', 'reports', 'exports'],
  portfolio: ['images', 'projects', 'documents'],
  tools: ['uploads', 'exports'],
  status: ['assets', 'incidents'],
}

export async function provision(storage) {
  const {data, error} = await storage.listBuckets()
  if (error) throw error
  for (const bucket of data) {
    if (Object.hasOwn(folders,bucket.id) && (bucket.public !== false || bucket.id !== bucket.name)) {
      throw Error('Unexpected bucket configuration for ' + bucket.id)
    }
  }
  for (const [name, paths] of Object.entries(folders)) {
    if (!data.some(bucket=>bucket.id===name)) {
      const result = await storage.createBucket(name, {public: false})
      if (result.error) throw result.error
    }
    for (const folder of paths) {
      // Supabase uses object paths as folders. Preserve any existing markers.
      const result = await storage.from(name).upload(folder + '/.emptyFolderPlaceholder',
        new Uint8Array(0), {contentType: 'application/octet-stream', upsert: false})
      if (result.error && Number(result.error.statusCode) !== 409 &&
          !['Duplicate','ResourceAlreadyExists','KeyAlreadyExists'].includes(result.error.code)) {
        throw result.error
      }
    }
  }
}

