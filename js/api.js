import {API_URL} from './config.js';
const TK='smartschool_token',UK='smartschool_user';
export const token=()=>localStorage.getItem(TK);
export const savedUser=()=>{try{return JSON.parse(localStorage.getItem(UK))}catch{return null}};
export const setSession=(t,u)=>{localStorage.setItem(TK,t);localStorage.setItem(UK,JSON.stringify(u))};
export const clearSession=()=>{localStorage.removeItem(TK);localStorage.removeItem(UK)};
export async function api(path,{method='GET',body,params}={}){
 const url=new URL(API_URL+path);
 if(params)for(const [k,v] of Object.entries(params))if(v!==''&&v!=null)url.searchParams.set(k,v);
 let res;
 try{res=await fetch(url,{method,headers:{'Content-Type':'application/json',...(token()?{Authorization:'Bearer '+token()}:{})},body:body===undefined?undefined:JSON.stringify(body)})}
 catch(error){console.error('[SmartSchool API] Fetch failed',{url:url.href,method,error});const reason=error instanceof Error?error.message:String(error);throw new Error('Network request failed: '+reason+'. Check the browser console for the underlying fetch error.')}
 const data=await res.json().catch(()=>({}));
 if(res.status===401&&token()&&!location.pathname.endsWith('login.html')&&!path.startsWith('/auth/login')){clearSession();location.href='login.html';throw new Error(data.error||'Session expired.')}
 if(!res.ok){const d=data.details;throw new Error((data.error||'Request failed.')+(Array.isArray(d)?' '+d.map(x=>`${x.field}: ${x.message}`).join('; '):''))}
 return data;
}
export const get=(p,params)=>api(p,{params});
export const post=(p,body={})=>api(p,{method:'POST',body});
export const put=(p,body)=>api(p,{method:'PUT',body});
export const patch=(p,body)=>api(p,{method:'PATCH',body});
export const del=p=>api(p,{method:'DELETE'});


/**
 * Fetch a file (such as a PDF) with the login token and return it as a Blob.
 */
export async function apiBlob(path, params) {
  const url = new URL(API_URL + path);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value != null) url.searchParams.set(key, value);
    }
  }

  let res;

  try {
    res = await fetch(url, { headers: token() ? { Authorization: 'Bearer ' + token() } : {} });
  } catch (error) {
    console.error('[SmartSchool API] Fetch failed', { url: url.href, method: 'GET', error });
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Network request failed: ${reason}. Check the browser console for the underlying fetch error.`);
  }

  if (res.status === 401 && token() && !location.pathname.endsWith('login.html')) {
    clearSession();
    location.href = 'login.html';
    throw new Error('Session expired.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Could not create the PDF.');
  }

  return res.blob();
}


/**
 * Send one file (such as a PDF or image) as the raw request body.
 */
export async function apiUpload(path, file, params) {
  const url = new URL(API_URL + path);

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value != null) url.searchParams.set(key, value);
    }
  }

  let res;

  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': file.type, ...(token() ? { Authorization: 'Bearer ' + token() } : {}) },
      body: file,
    });
  } catch (error) {
    console.error('[SmartSchool API] Fetch failed', { url: url.href, method: 'POST', error });
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Network request failed: ${reason}. Check the browser console for the underlying fetch error.`);
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token() && !location.pathname.endsWith('login.html')) {
    clearSession();
    location.href = 'login.html';
    throw new Error('Session expired.');
  }

  if (!res.ok) throw new Error(data.error || 'Could not upload the file.');

  return data;
}
