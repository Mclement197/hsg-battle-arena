// Verified architecture snapshot, 27 October 2026. Coordinates are illustrative, not network addresses.
export const nodes = [
{id:'browser',name:'Visitor browser',kind:'client',position:[-10,0,-4],description:'A visitor opens the public address on a phone or computer. Their browser requests the hub, game or dashboards.',url:'/'},
{id:'cloudflare',name:'Cloudflare',kind:'cloud',position:[-6,0,-4],description:'The public hostname receives HTTPS requests. Existing path rules choose the corresponding local service through the tunnel.'},
{id:'laptop',name:'Physical laptop',kind:'laptop',position:[2,0,-4],description:'One Linux laptop is the origin machine. The connector and separate app services run here; this is not a remote data center.'},
{id:'connector',name:'Tunnel connector',kind:'connector',position:[-2,0,-4],description:'cloudflared runs on the physical laptop and maintains an outbound connection to Cloudflare. It is software, not another physical server.'},
{id:'hub',name:'Project hub',kind:'service',position:[6,0,-4],description:'The root page helps visitors navigate public project tools. It is a separate process, not the host for the other apps.',url:'/'},
{id:'game',name:'Battle Arena game',kind:'service',position:[10,0,-4],description:'A separate classroom game app handles browser players and presenter view. Active rooms are in memory and reset when its process restarts.',url:'/game/'},
{id:'usage',name:'Usage dashboard',kind:'service',position:[6,0,0],description:'A separate public dashboard service. Its information is not a deployment control.',url:'/usage'},
{id:'graphs',name:'Source graphs',kind:'service',position:[10,0,0],description:'A separate source explorer shows allowlisted code metadata. Its diagrams describe source, not current service health.',url:'/graphs/'},
{id:'developer',name:'Local edit',kind:'source',position:[-10,0,5],description:'A person or authorized agent changes a local working tree. Uncommitted files can differ from what is on GitHub.'},
{id:'github',name:'GitHub source',kind:'source',position:[-6,0,5],description:'Shared repository and history. Publishing source here does not by itself deploy the running laptop checkout.',url:'https://github.com/Mclement197/hsg-battle-arena'},
{id:'release',name:'Authorized update',kind:'source',position:[-2,0,5],description:'An authorized operator or agent deliberately reviews and updates the running checkout and restarts an affected service if required. No automated push-to-live path or deployment dashboard was verified.'},
{id:'verify',name:'Public verification',kind:'source',position:[2,0,5],description:'After a scoped change, verify the actual public HTTPS route. Rollback also requires an intentional local restore and check.'}
];
// The connector and services are logical components of one physical laptop, not extra machines.
export const edges = [
['browser','cloudflare','traffic'],['cloudflare','connector','traffic'],['connector','laptop','traffic'],
['laptop','hub','traffic'],['laptop','game','traffic'],['laptop','usage','traffic'],['laptop','graphs','traffic'],
['developer','github','optional'],['developer','release','change'],['github','release','optional'],['release','laptop','change'],['laptop','verify','change']
];

// A portrait overview keeps the same directed graph but flows down the screen.
// These are diagram placements, not a second set of physical machines.
export const portraitPositions = {
 browser:[-3.4,0,-7],cloudflare:[0,0,-7],connector:[-3.4,0,-3],
 laptop:[0,0,-3],hub:[3.4,0,-3],game:[-3.4,0,1],usage:[0,0,1],graphs:[3.4,0,1],
 developer:[-3.4,0,5],github:[0,0,5],release:[3.4,0,5],verify:[0,0,9]
};
