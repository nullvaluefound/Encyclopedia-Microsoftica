// A failed module preload can survive a document reload in WebKit. On
// explicit retry, refresh only the static files which failed at startup.
// No page address, fragment, storage or learner input supplies these paths.
export function watchStartupAssets(){
  const failed=new Set<string>();
  function remember(event:Event) {
    const link=event.target;
    if(!event.isTrusted||!(link instanceof HTMLLinkElement)||link.ownerDocument!==document||
      !['modulepreload','stylesheet'].includes(link.rel)||failed.size>=64)return;
    const url=new URL(link.href,document.baseURI);
    if(!/^https?:$/.test(url.protocol)||url.origin!==location.origin||url.search||url.hash||url.username||url.password)return;
    if(import.meta.env.MODE==='pages'&&!url.pathname.startsWith(import.meta.env.BASE_URL))return;
    if(/^\/assets\/[\w.-]{1,80}-[\w-]{8,24}\.(?:js|css)$/.test(
      import.meta.env.MODE==='pages'?url.pathname.slice(import.meta.env.BASE_URL.length-1):url.pathname
    ))failed.add(url.pathname);
  }
  window.addEventListener('error',remember,true);
  return {
    stop:()=>window.removeEventListener('error',remember,true),
    async refresh(){
      if(!failed.size)return;
      const controller=new AbortController();
      const timer=window.setTimeout(()=>controller.abort(),5000);
      try{
        await Promise.allSettled([...failed].map(path=>fetch(path,{
          signal:controller.signal,cache:'reload',mode:'same-origin',credentials:'omit',
          referrerPolicy:'no-referrer',redirect:'error',
        }).then(response=>response.arrayBuffer())));
      } finally {
        window.clearTimeout(timer);
      }
    },
  };
}
