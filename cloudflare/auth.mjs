const cache=new Map();
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),x=>x.charCodeAt(0));
export async function authenticate(request,env){
 if(!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN||'')||!env.ACCESS_AUD||env.ACCESS_AUD.startsWith('REPLACE'))throw Object.assign(Error('Вход Cloudflare Access ещё не настроен'),{status:503});
 const jwt=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!jwt||jwt.length>16000)throw Object.assign(Error('Требуется вход через Cloudflare Access'),{status:401});
 try{
  const parts=jwt.split('.');if(parts.length!==3)throw Error();
  const head=JSON.parse(new TextDecoder().decode(decode(parts[0]))),claims=JSON.parse(new TextDecoder().decode(decode(parts[1])));
  const now=Math.floor(Date.now()/1000),issuer='https://'+env.ACCESS_TEAM_DOMAIN;
  if(head.alg!=='RS256'||claims.iss!==issuer||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+30||claims.nbf>now+30||!(Array.isArray(claims.aud)?claims.aud:[claims.aud]).includes(env.ACCESS_AUD)||typeof claims.email!=='string')throw Error();
  let keys=cache.get(issuer);
  if(!keys||keys.until<Date.now()||!keys.items.some(k=>k.kid===head.kid)){
   const response=await fetch(issuer+'/cdn-cgi/access/certs');if(!response.ok)throw Error();
   keys={items:(await response.json()).keys,until:Date.now()+300000};cache.set(issuer,keys);
  }
  const jwk=keys.items.find(k=>k.kid===head.kid&&k.kty==='RSA');if(!jwk)throw Error();
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error();
  return claims.email;
 }catch{throw Object.assign(Error('Сессия входа недействительна. Войдите заново.'),{status:401})}
}
export function sameOrigin(request){
 if(request.headers.get('Origin')!==new URL(request.url).origin)throw Object.assign(Error('Недопустимый источник запроса'),{status:403});
}
