/** Local/prod health endpoint (plain JS for zero-build Netlify functions). */
export async function handler() {
  const mode = process.env.GENERATION_MODE || 'mock'
  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
    body: JSON.stringify({
      ok: true,
      mode,
      service: 'steven-atoms-demo',
      title: 'Steven Atoms Demo',
    }),
  }
}
