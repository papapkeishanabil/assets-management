import {createClient}from'npm:@supabase/supabase-js@2.110.8';
import{createPublicQrHandler}from'./handler.js';
Deno.serve(createPublicQrHandler({createClient,env:(name:string)=>Deno.env.get(name)}));
