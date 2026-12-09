// Public-app hosting/request map reviewed 7 December 2026; static, not a health monitor. Coordinates are illustrative.
export const nodes = [
{id:'browser',name:'Visitor browser',kind:'client',position:[-10,0,-4],description:'A visitor opens the public address on a phone or computer. Their browser requests the hub, game or dashboards.',url:'/'},
{id:'cloudflare',name:'Cloudflare',kind:'cloud',position:[-6,0,-4],description:'The public hostname receives HTTPS requests. Existing path rules choose the corresponding local service through the tunnel.'},
{id:'laptop',name:'Physical laptop',kind:'laptop',position:[2,0,-4],description:'One Linux laptop runs the tunnel connector and all four app services shown here. The white dotted links mean these programs run on this machine; they are not separate computers or extra network hops.'},
{id:'connector',name:'Tunnel connector',kind:'connector',position:[-2,0,-4],description:'cloudflared runs on the physical laptop and maintains an outbound connection to Cloudflare. Incoming requests travel through this connector to the four AFP app services shown. Other local processes and admin routes are outside this view. The tunnel is initiated outbound, distinct from request direction. It is software, not another physical server.'},
{id:'hub',name:'Project hub',kind:'service',position:[6,0,-4],description:'This process serves the project hub and the security dashboard at /security/. The game, usage dashboard and source graphs run in separate processes on the same laptop.',url:'/'},
{id:'game',name:'Battle Arena game',kind:'service',position:[10,0,-4],description:'A separate classroom game app handles browser players and presenter view. Active rooms are in memory and reset when its process restarts.',url:'/game/'},
{id:'usage',name:'Usage dashboard',kind:'service',position:[6,0,0],description:'A separate public reporting service on the laptop. Its information is not a deployment control. The security dashboard belongs to the hub process, not this service.',url:'/usage'},
{id:'graphs',name:'Source graphs',kind:'service',position:[10,0,0],description:'A separate source explorer shows allowlisted code metadata. Its diagrams describe source, not current service health.',url:'/graphs/'},
{id:'developer',name:'Local edit',kind:'source',position:[-10,0,5],description:'A person or authorized agent changes a local working tree. Uncommitted files can differ from what is on GitHub.'},
{id:'github',name:'GitHub source',kind:'source',position:[-6,0,5],description:'Shared repository and history. GitHub CI runs tests and secrets scanning, not deployment. Publishing source here does not by itself deploy the running laptop checkout.',url:'https://github.com/Mclement197/hsg-battle-arena'},
{id:'release',name:'Authorized update',kind:'source',position:[-2,0,5],description:'An authorized operator or agent deliberately reviews and updates the running checkout and restarts an affected service if required. No automated push-to-live path or deployment dashboard was verified.'},
{id:'verify',name:'Public verification',kind:'source',position:[2,0,5],description:'After a scoped change, verify the actual public HTTPS route. Rollback also requires an intentional local restore and check.'}
];
// The connector and services are logical components of one physical laptop, not extra machines.
export const edges = [
['browser','cloudflare','traffic'],['cloudflare','connector','traffic'],
['connector','hub','traffic'],['connector','game','traffic'],['connector','usage','traffic'],['connector','graphs','traffic'],
['developer','github','optional'],['developer','release','change'],['github','release','optional'],['release','laptop','change'],['laptop','verify','change']
];

// A portrait overview keeps the same directed graph but flows down the screen.
// These are diagram placements, not a second set of physical machines.
export const portraitPositions = {
 browser:[-3.4,0,-7],cloudflare:[0,0,-7],connector:[-3.4,0,-3],
 laptop:[0,0,-3],hub:[3.4,0,-3],game:[-3.4,0,1],usage:[0,0,1],graphs:[3.4,0,1],
 developer:[-3.4,0,5],github:[0,0,5],release:[3.4,0,5],verify:[0,0,9]
};

// Host containment is not a network hop.
export const hostedIds = ['laptop','connector','hub','game','usage','graphs'];
// Deployment/hosting relationships are separate from directed request and change flows.
export const hostingEdges = hostedIds.filter(id=>id!=='laptop').map(id=>['laptop',id,'hosting']);
export function hostingRoutePoints(from,to,portrait=false){
 const position=id=>portrait?portraitPositions[id]:nodes.find(n=>n.id===id).position;
 const a=position(from),b=position(to),start=[a[0],a[2]],end=[b[0],b[2]];let points;
 if(to==='connector'||to==='hub')points=[start,end];
 else if(portrait){
  const lane=to==='game'?-1.7:1.7;
  points=to==='graphs'?[start,[lane,a[2]],[lane,-1],[b[0],-1],end]:[start,[lane,a[2]],[lane,b[2]],end];
 }else if(to==='game')points=[start,[a[0],-5.5],[b[0],-5.5],end];
 else points=to==='graphs'?[start,[4,a[2]],[4,-1.5],[b[0],-1.5],end]:[start,[4,a[2]],[4,b[2]],end];
 return points.map(([x,z])=>[x,.16,z]);
}
export function routePoints(from,to,portrait=false){
 const position=id=>portrait?portraitPositions[id]:nodes.find(n=>n.id===id).position;
 const a=position(from),b=position(to);let points;
 if(from==='connector'&&['hub','game','usage','graphs'].includes(to))points=portrait?[[a[0],a[2]],[a[0]-1.45,-5],[b[0]+1.4,-5],[b[0]+1.4,b[2]],[b[0],b[2]]]:[[a[0],a[2]],[a[0],-6],[b[0]+1.4,-6],[b[0]+1.4,b[2]],[b[0],b[2]]];
 else if(from==='developer'&&to==='release')points=[[a[0],a[2]],[a[0],7],[b[0],7],[b[0],b[2]]];
 else if(from==='release'&&to==='laptop')points=portrait?[[a[0],a[2]],[4.9,a[2]],[4.9,-5],[0,-5],[b[0],b[2]]]:[[a[0],a[2]],[0,3],[0,-2],[b[0],b[2]]];
 else if(portrait&&from==='laptop'&&to==='verify')points=[[a[0],a[2]],[1.7,-1],[1.7,9],[b[0],b[2]]];
 else points=[[a[0],a[2]],[b[0],b[2]]];
 return points.map(([x,z])=>[x,.2,z]);
}
