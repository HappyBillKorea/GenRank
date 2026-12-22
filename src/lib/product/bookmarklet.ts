// PC 북마크 버튼. 사용자가 상품 페이지에서 누르면, 그 사람 브라우저에 이미 열려 있는 페이지의 상품 정보(제목·메타·JSON-LD·보이는 가격)만
// 모아 /add 로 넘긴다. 주소의 # 뒤에 실어서 서버 접속 기록에는 남지 않는다. 로그인 정보·쿠키는 읽지 않는다.
// 아래 함수는 글자로 바뀌어 다른 사이트에서 실행되므로 바깥 값을 쓰면 안 된다.
const SOURCE = `(function(){
var d=document,h='<title>'+d.title.replace(/</g,' ')+'</title>',best=0,won='';
d.querySelectorAll('meta').forEach(function(m){var k=m.getAttribute('property')||m.getAttribute('name')||m.getAttribute('itemprop')||'';if(/^(og:(title|site_name|brand|price)|product:|brand$|price)/i.test(k))h+=m.outerHTML});
d.querySelectorAll('script[type="application/ld+json"]').forEach(function(s){if(s.textContent.length<40000&&h.length<80000)h+='<script type="application/ld+json">'+s.textContent+'<\\/script>'});
d.querySelectorAll('strong,span,em,b,p,div,ins').forEach(function(e){var t=e.textContent;if(t.length>16)return;var m=t.match(/^\\s*[₩]?\\s*(\\d{1,3}(?:,\\d{3})+)\\s*원?\\s*$/);if(!m)return;var p=e.parentElement?e.parentElement.textContent:'';if(!/[원₩]/.test(t)&&!(p.length<60&&/[원₩]/.test(p)))return;var r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||r.top+scrollY>1600||/line-through/.test(c.textDecorationLine)||e.closest('del,s'))return;var f=parseFloat(c.fontSize);if(f>best){best=f;won=m[1]}});
if(won)h+='<meta name="price" content="'+won+'">';
var u='__ORIGIN__/add#p='+encodeURIComponent(JSON.stringify({u:location.href.slice(0,2000),h:h.slice(0,100000)}));
if(!window.open(u,'_blank'))location.href=u;
})()`;

export const bookmarklet = (origin: string) => `javascript:${encodeURIComponent(SOURCE.replace("__ORIGIN__", origin).replace(/\n/g, ""))}`;
