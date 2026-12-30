const paths=new Map(['session','catalog','orders','balance','checkout','products'].map(k=>['/api/miniapp/'+k,k]))
export async function onRequest({request,env}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 const send=(body,status)=>Response.json(body,{status,headers})
 const fail=(status=403,error='forbidden')=>send({ok:false,error},status)
 const url=new URL(request.url)
 const route=paths.get(url.pathname)
 if(!route||url.search||env.MINIAPP_ENABLED!=='1')return fail(404,'not_found')
 const post=route==='checkout'
 if(request.method!==(post?'POST':'GET'))return fail(405)
 const upstreamHeaders={Accept:'application/json'}
 if(route!=='products'){
  const auth=request.headers.get('X-Telegram-Init-Data')
  if(!auth||auth.length>8192)return fail()
  upstreamHeaders['X-Telegram-Init-Data']=auth
 }
 let payload
 if(post){
  if(request.headers.get('Origin')!==url.origin||request.headers.get('Content-Type')!=='application/json')return fail()
  const limit=16*1024
  const length=request.headers.get('Content-Length')
  if(length!==null){
   if(!/^[0-9]+$/.test(length))return fail(400)
   if(Number(length)>limit)return fail(413,'payload_too_large')
  }
  if(!request.body)return fail(400)
  const reader=request.body.getReader()
  const bytes=new Uint8Array(limit)
  let size=0,body
  try{
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    if(value.byteLength>limit-size){
     reader.cancel().catch(()=>{})
     return fail(413,'payload_too_large')
    }
    bytes.set(value,size)
    size+=value.byteLength
   }
   if(length!==null&&Number(length)!==size)return fail(400)
   body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)))
  }catch{return fail(400)}
  finally{reader.releaseLock()}
  if(!body||Object.keys(body).sort().join()!=='idempotency_key,product_id,quantity'||
    !/^[\w-]{1,100}$/.test(String(body.product_id))||typeof body.product_id!=='string'||
    !Number.isInteger(body.quantity)||body.quantity<1||body.quantity>10||
    typeof body.idempotency_key!=='string'||!/^[a-f0-9-]{36}$/i.test(body.idempotency_key))return fail(400)
  upstreamHeaders['Content-Type']='application/json'
  payload=JSON.stringify(body)
 }
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),18000)
 try{
  const path=route==='products'?'/api/catalog/v1':url.pathname
  upstreamHeaders['Cache-Control']='no-cache'
  const options={method:request.method,headers:upstreamHeaders,redirect:'manual',signal:controller.signal}
  if(post)options.body=payload
  const res=await fetch('https://threeadigi-bot.onrender.com'+path,options)
  if(res.status>=300&&res.status<400)return fail(502,'unavailable')
  if(!res.headers.get('content-type')?.includes('application/json'))return fail(502,'unavailable')
  const data=await res.json()
  if(!res.ok)return fail([400,401,402,403,404,409,429].includes(res.status)?res.status:502,
    ['forbidden','out_of_stock','invalid_quantity','idempotency_conflict','price_unavailable','product_not_found'].includes(data?.error)?data.error:'unavailable')
  if(route!=='products'&&data.ok!==true)return fail(502)
  if(post&&(data.payments_enabled!==false||data.dry_run!==true))return fail(502)
  if(route==='session'&&data.payments_enabled!==false)return fail()
  return send(data,200)
 }catch(error){
  const kind=['TimeoutError','AbortError','TypeError','SyntaxError'].includes(error?.name)?error.name:'Other'
  console.error('Miniapp upstream failure',route,kind)
  return fail(502,'unavailable')
 }finally{clearTimeout(timer)}
}
