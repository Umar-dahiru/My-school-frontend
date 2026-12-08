// Tenant identity is resolved by the backend from the verified browser domain (Origin).
// School users therefore authenticate with email and password only.
import {post,setSession,clearSession,savedUser,token} from './api.js';
export const user=()=>token()?savedUser():null;
export async function login(email,password){
 const r=await post('/auth/login',{email:email.trim(),password});
 setSession(r.token,r.user);
 return r.user;
}
export async function logout(){try{await post('/auth/logout')}catch{}clearSession();location.href='login.html'}
export function guard(roles){const u=user();if(!u){location.href='login.html';return null}if(roles&&!roles.includes(u.role)){location.href='dashboard.html';return null}return u}
