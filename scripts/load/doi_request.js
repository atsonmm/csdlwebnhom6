import http from 'k6/http'; import { Counter } from 'k6/metrics';
const ok=new Counter('a_ok'),l=new Counter('a_429'),x=new Counter('a_5xx'); export const options={vus:+__ENV.V,duration:'22s'};
export default function(){const u=__ENV.K=='ne'?`/api/events?q=${Math.random()}`:['/api/home','/api/events','/api/events/da-quang-live-show/availability'][__ITER%3];const r=http.get('http://frontend'+u,{timeout:'15s'});(r.status==200?ok:r.status==429?l:x).add(1)}
