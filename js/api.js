import {API_URL, USES_REFRESH_SESSIONS} from './config.js';
const TK='smartschool_token',UK='smartschool_user';
let sessionExpiryRedirect='login.html';
export const token=()=>localStorage.getItem(TK);
export const savedUser=()=>{try{return JSON.parse(localStorage.getItem(UK))}catch{return null}};
export const setSession=(t,u)=>{localStorage.setItem(TK,t);localStorage.setItem(UK,JSON.stringify(u))};
export const clearSession=()=>{localStorage.removeItem(TK);localStorage.removeItem(UK)};
let refreshInFlight = null;
async function refreshAccessToken() {
 if (!refreshInFlight) {
  refreshInFlight = (async () => {
   for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(new URL(API_URL + '/auth/refresh'), {
     method: 'POST',
     credentials: 'include',
     headers: { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'school_member' },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 409 && attempt < 3) {
     await new Promise(resolve => setTimeout(resolve, 1000));
     continue;
    }
    if (!response.ok || !data.token) {
     const error = new Error(data.error || 'Session expired.');
     error.name = response.status >= 500 || response.status === 429 || response.status === 409 ? 'RefreshUnavailableError' : 'SessionExpiredError';
     throw error;
    }
    setSession(data.token, savedUser());
    return data.token;
   }
   const error = new Error('Another tab is renewing this session. Retry shortly.');
   error.name = 'RefreshUnavailableError';
   throw error;
  })().finally(() => { refreshInFlight = null; });
 }
 return refreshInFlight;
}

const isLoginPath = path => ['/auth/login','/auth/platform-login','/auth/parent-login','/auth/parent-register','/auth/parent-verify-email','/auth/refresh'].some(prefix => path === prefix || path.startsWith(prefix + '/'));
async function fetchWithSession(url, options, path) {
 const send = accessToken => fetch(url, {
  ...options,
  credentials: USES_REFRESH_SESSIONS ? 'include' : 'same-origin',
  headers: { ...(options.headers || {}), ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}), ...(path.endsWith('auth/logout') ? { 'X-Nextech-Refresh': '1', 'X-Nextech-Session-Type': 'school_member' } : {}) },
 });
 let response = await send(token());
 if (response.status === 401 && token() && USES_REFRESH_SESSIONS && !isLoginPath(path)) {
  try {
   const refreshed = await refreshAccessToken();
   response = await send(refreshed);
  } catch (error) {
   if (error?.name === 'RefreshUnavailableError') throw error;
   const data = await response.json().catch(() => ({}));
   handleSessionExpiry(data.error || 'Session expired.');
  }
 }
 return response;
}


/**
 * Configure the destination used when an authenticated request receives 401.
 * The legacy frontend keeps the default login.html destination; React sets /login.
 */
export const setSessionExpiryRedirect=(path)=>{
 if(typeof path!=='string'||!path.trim()) throw new TypeError('Session expiry redirect must be a non-empty path.');
 sessionExpiryRedirect=path;
};

const handleSessionExpiry=(message='Session expired.')=>{
 const hadToken=!!token();
 if(!hadToken) return;
 clearSession();
 const currentPath=location.pathname;
 const loginPaths=[sessionExpiryRedirect,'login.html','/login'];
 const alreadyOnLogin=loginPaths.some(path=>currentPath===path||currentPath.endsWith('/'+path));
 if(!alreadyOnLogin) location.href=sessionExpiryRedirect;
 const error=new Error(message); error.name='SessionExpiredError'; throw error;
};

export async function api(path,{method='GET',body,params}={}){
 const url=new URL(API_URL+path);
 if(params)for(const [k,v] of Object.entries(params))if(v!==''&&v!=null)url.searchParams.set(k,v);
 let res;
 try{res=await fetchWithSession(url,{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)},path)}
 catch(error){if(error instanceof Error && ['SessionExpiredError','RefreshUnavailableError'].includes(error.name))throw error;throw new Error('Cannot reach the server. Check that the API is running and API_URL in js/config.js is correct.')}
 const data=await res.json().catch(()=>({}));
 if(res.status===401&&token()&&!path.startsWith('/auth/login'))handleSessionExpiry(data.error||'Session expired.');
 if(!res.ok){
  const details=Array.isArray(data.details)
   ? data.details.map(item=>[item.field,item.message].filter(Boolean).join(': ')).join('; ')
   : '';
  const requestId=data.requestId||res.headers.get('cf-ray');
  const statusNote=`HTTP ${res.status} at ${path}.`;
  const referenceNote=requestId?` Reference ID: ${requestId}. Share this ID with support if the problem continues.`:'';
  throw new Error([data.error||'Request failed.',details,statusNote,referenceNote].filter(Boolean).join(' '));
 }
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
    res = await fetchWithSession(url, { headers: {} }, path);
  } catch (error) {
    if (['SessionExpiredError','RefreshUnavailableError'].includes(error?.name)) throw error;
    throw new Error('Cannot reach the server. Check that the API is running and API_URL in js/config.js is correct.');
  }

  if (res.status === 401 && token()) handleSessionExpiry();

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
    res = await fetchWithSession(url, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    }, path);
  } catch (error) {
    if (['SessionExpiredError','RefreshUnavailableError'].includes(error?.name)) throw error;
    throw new Error('Cannot reach the server. Check that the API is running and API_URL in js/config.js is correct.');
  }

  const data = await res.json().catch(() => ({}));

  if (res.status === 401 && token()) handleSessionExpiry(data.error || 'Session expired.');

  if (!res.ok) throw new Error(data.error || 'Could not upload the file.');

  return data;
}
