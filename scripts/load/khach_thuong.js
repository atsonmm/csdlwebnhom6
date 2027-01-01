import http from 'k6/http'; import { sleep } from 'k6'; import { Counter, Trend } from 'k6/metrics';
const t=new Trend('xem_trang_ms',true), a=new Trend('xem_ve_con_lai_ms',true), bad=new Counter('khach_loi'), n=new Counter('khach_ok');
export const options={vus:5,duration:'15s',summaryTrendStats:['med','p(95)','max']};
export default function(){ for(const [p,m] of [['/api/home',t],['/api/events/da-quang-live-show',t],['/api/events/da-quang-live-show/availability',a]]){const r=http.get('http://frontend'+p,{timeout:'15s'});m.add(r.timings.duration);r.status==200?n.add(1):bad.add(1)} sleep(1)}
