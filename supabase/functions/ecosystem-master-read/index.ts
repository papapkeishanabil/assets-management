import {createClient}from'https://esm.sh/@supabase/supabase-js@2.110.8';
import{createMasterReadHandler}from'./handler.js';
Deno.serve(createMasterReadHandler({createClient,env:(name:string)=>Deno.env.get(name)}));
