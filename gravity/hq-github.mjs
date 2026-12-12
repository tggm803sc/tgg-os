/** Private GitHub adapter for the bounded Gravity assignment worker. */
const allowed=new Set(['tggm803sc/tggm','tggm803sc/tgg-os']);
const fail=code=>Object.assign(new Error(code),{code});
const branch=x=>encodeURIComponent(x);
const encodePath=s=>s.split('/').map(encodeURIComponent).join('/');
export function createHqGithub({token,fetcher=globalThis.fetch}={}){
  if(typeof token!=='string'||token.length<20)throw fail('github-installation-token-required');
  const writeGuard=new Map();
  async function req(repo,tail,{method='GET',data,missing=false}={}){
    if(!allowed.has(repo))throw fail('repository-not-approved');
    let res;
    try{
      res=await fetcher('https://api.github.com/repos/'+repo+tail,{
        method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
        headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
        body:data===undefined?undefined:JSON.stringify(data),
      });
    }catch{throw fail('github-unreachable');}
    if(res.status===404&&missing)return null;
    if(!res.ok)throw fail('github-http-'+res.status);
    return res.json();
  }
  const ref=async(repo,name,missing=false)=>(await req(repo,'/git/ref/heads/'+branch(name),{missing}))?.object?.sha??null;
  const base=repo=>ref(repo,'main');
  const contents=(owner,name,{path,ref})=>req(owner+'/'+name,'/contents/'+encodePath(path)+'?ref='+branch(ref));
  function same(intent, repo, refname, path){
    return intent?.repo===repo&&intent.branch===refname&&intent.path===path;
  }
  const engine={
    async contents(_token,owner,name,arg){return {status:200,data:await contents(owner,name,arg)};},
    async putFile(_token,owner,name,{path,content,message,ref:refname}){
      const repo=owner+'/'+name, i=writeGuard.get(repo);
      if(!same(i,repo,refname,path)||await ref(repo,refname)!==i.baseCommit||await base(repo)!==i.baseCommit)throw fail('scoped-branch-drift');
      const old=await contents(owner,name,{path,ref:i.baseCommit});
      if(typeof old?.sha!=='string'||old.type!=='file')throw fail('approved-file-not-found');
      writeGuard.delete(repo);
      const r=await req(repo,'/contents/'+encodePath(path),{method:'PUT',data:{
        message,content:Buffer.from(content,'utf8').toString('base64'),sha:old.sha,branch:refname,
      }});
      return {ok:true,status:200,data:r};
    },
  };
  return {
    engine,base,
    async readPublicBuild(repo){
      if(repo!=='tggm803sc/tggm')return null;
      const res=await fetcher('https://tggm803sc.github.io/tggm/world/tgg-preview-build.json',{
        method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
      });
      if(!res.ok)throw fail('public-build-stamp-unavailable');
      return res.json();
    },
    readEvidence:(repo,path)=>{
      if(!/^\/(?:pulls\/[1-9][0-9]*|commits\/[a-f0-9]{40}\/check-runs\?per_page=100&filter=latest|deployments\?sha=[a-f0-9]{40}&environment=github-pages&per_page=100|deployments\/[1-9][0-9]*\/statuses\?per_page=100)$/.test(path))throw fail('evidence-route-not-approved');
      return req(repo,path);
    },
    async read(repo,c,path){
      const [owner,name]=repo.split('/');
      const f=await contents(owner,name,{path,ref:c});
      if(!f||f.type!=='file'||f.encoding!=='base64'||typeof f.content!=='string')throw fail('approved-file-not-inline');
      return Buffer.from(f.content,'base64').toString('utf8');
    },
    async createBranch(i){
      if(i.branch!=='builder/hq-'+i.id||await base(i.repo)!==i.baseCommit)throw fail('scoped-branch-drift');
      if(await ref(i.repo,i.branch,true)!==null)throw fail('branch-already-exists-review-required');
      const answer=await req(i.repo,'/git/refs',{method:'POST',data:{ref:'refs/heads/'+i.branch,sha:i.baseCommit}});
      if(answer.ref!=='refs/heads/'+i.branch||answer.object?.sha!==i.baseCommit)throw fail('branch-creation-unverified');
      writeGuard.set(i.repo,i);
    },
    async verifyBranch(i){
      const c=await ref(i.repo,i.branch);
      const detail=await req(i.repo,'/commits/'+branch(c));
      if(detail.sha!==c||detail.parents?.length!==1||detail.parents[0].sha!==i.baseCommit||
         detail.files?.length!==1||detail.files[0].filename!==i.path||detail.files[0].status!=='modified')throw fail('scoped-commit-diff-unverified');
      return c;
    },
    async openDraft(i,head,check){
      if(!check?.passed||check.sha256!==i.patch.after||await ref(i.repo,i.branch)!==head||await base(i.repo)!==i.baseCommit)throw fail('draft-gate-drift');
      const pr=await req(i.repo,'/pulls',{method:'POST',data:{
        title:'HQ Builder pilot: '+i.id,base:'main',head:i.branch,draft:true,
        body:'Preapproved one-file Markdown assignment. Fixed local checks passed on approved patch bytes and read back at '+head+'.\n\nScope: '+i.path+'\n\nApproval receipt: '+i.approval+'. This is a draft; GitHub checks and independent review still apply. No auto-merge or release.',
      }});
      if(!pr?.draft||pr.head?.sha!==head||!pr.html_url?.startsWith('https://github.com/'+i.repo+'/pull/'))throw fail('draft-receipt-not-verified');
      return {draft:true,head,url:pr.html_url};
    },
  };
}
