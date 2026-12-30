let webapp
export function telegram(){return webapp}
export async function init(){
 const sdk=window.Telegram?.WebApp
 if(typeof sdk?.initData!=='string'||!sdk.initData.trim())return
 webapp=sdk
 webapp?.ready()
 webapp?.expand()
}
export async function request(route,body){
 const publicRead=route==='products'
 const headers={Accept:'application/json'}
 if(!publicRead){
  if(!webapp?.initData)throw Error('auth')
  headers['X-Telegram-Init-Data']=webapp.initData
 }
 if(body)headers['Content-Type']='application/json'
 const url='/api/miniapp/'+route
 const response=await fetch(url,{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body),
  cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(20000)})
 if([401,403].includes(response.status))throw Error('auth')
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('offline')
 const data=await response.json()
 if(!response.ok||(!publicRead&&data.ok!==true))throw Error(['out_of_stock','invalid_quantity','idempotency_conflict','price_unavailable'].includes(data.error)?data.error:'offline')
 return data
}
