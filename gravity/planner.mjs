// Local inference produces a proposal only; never executes model output.
export async function planJob(job,{model,fetcher=fetch,signal=AbortSignal.timeout(120000)}){
 if(!model||typeof model!=='string')throw new Error('Local model not configured');
 const response=await fetcher('http://127.0.0.1:11434/api/chat',{method:'POST',redirect:'error',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,messages:[{role:'system',content:'Produce a read-only development plan. Do not claim to have edited files or run tests.'},{role:'user',content:JSON.stringify({repository:job.repository,assignment:job.prompt})}]})});
 if(!response.ok)throw new Error('Local model unavailable');
 const result=await response.json();const plan=result.message?.content;
 if(typeof plan!=='string'||!plan.trim()||plan.length>100000)throw new Error('Invalid model response');
 return {kind:'proposal',plan,execution:false};
}
