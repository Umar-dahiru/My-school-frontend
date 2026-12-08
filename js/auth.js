// The server enforces permissions. Role checks here only decide what to show.
import {post,setSession,clearSession,savedUser,token} from './api.js';
export const user=()=>token()?savedUser():null;
export async function login(schoolCode,email,password){
 const r=await post('/auth/login',{schoolCode:schoolCode.trim().toUpperCase(),email,password});
 setSession(r.token,r.user);
 localStorage.setItem('ss_school_code',schoolCode.trim().toUpperCase());
 return r.user;
}
export async function logout(){try{await post('/auth/logout')}catch{}clearSession();location.href='login.html'}
export function guard(roles){const u=user();if(!u){location.href='login.html';return null}if(roles&&!roles.includes(u.role)){location.href='dashboard.html';return null}return u}
