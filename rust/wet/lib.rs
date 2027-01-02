// ABI 4 independent Rust implementation of the ordered reference exchanges.
use std::alloc::{alloc, Layout};
use std::slice;
#[no_mangle]
pub extern "C" fn vox_abi()->u32 {4}
#[no_mangle]
pub extern "C" fn blood_alloc(bytes:usize, align:usize)->*mut u8 {
    Layout::from_size_align(bytes,align).ok().map(|l|unsafe{alloc(l)}).unwrap_or(std::ptr::null_mut())
}
const DIR:[(i32,i32);4]=[(1,0),(-1,0),(0,1),(0,-1)];
const REJECT:u64=u64::MAX;
struct Shape {w:i32,h:i32,d:i32,p:i32,cx:i32,cy:i32,cz:i32}
impl Shape {
    fn idx(&self,x:i32,y:i32,z:i32)->usize{(x+y*self.w+z*self.p) as usize}
    fn chunk(&self,x:i32,y:i32,z:i32)->usize {((x>>4)+(y>>4)*self.cx+(z>>4)*self.cx*self.cy) as usize}
    fn wake(&self,next:&mut [u8],x:i32,y:i32,z:i32){
        let s=self.chunk(x,y,z);next[s]=1;
        if x&15==0&&x>>4>0 {next[s-1]=1}
        if x&15==15&&x>>4<self.cx-1 {next[s+1]=1}
        let cx=self.cx as usize;let cp=(self.cx*self.cy) as usize;
        if y&15==0&&y>>4>0 {next[s-cx]=1}
        if y&15==15&&y>>4<self.cy-1 {next[s+cx]=1}
        if z&15==0&&z>>4>0 {next[s-cp]=1}
        if z&15==15&&z>>4<self.cz-1 {next[s+cp]=1}
    }
    fn scan(&self,rev:u32,awake:&[u8],next:&mut[u8],mut visit:impl FnMut(i32,i32,i32,usize,&mut[u8])){
        for y in 3..self.h-1 {for zi in 1..self.d-1 {
            let z=if rev&1!=0 {self.d-1-zi}else{zi};
            for xc in 0..self.cx{
                let c=if rev&2!=0{self.cx-1-xc}else{xc};
                let chunk=self.chunk(c*16,y,z);
                if awake[chunk]|next[chunk]==0{continue}
                let lo=1.max(c*16);let hi=(self.w-1).min((c+1)*16);
                for q in lo..hi {let x=if rev&2!=0{hi+lo-1-q}else{q};visit(x,y,z,self.idx(x,y,z),next);}
            }
        }}
    }
    fn interior(&self,x:i32,z:i32)->bool {x>=1&&x<self.w-1&&z>=1&&z<self.d-1}
}
fn direction(x:i32,y:i32,z:i32,s:u32)->usize{
    ((((x+1)as u32).wrapping_mul(1597334677)^((z+1)as u32).wrapping_mul(3812015801)^s).wrapping_add(y as u32)&3)as usize
}
// Called only by the adapter with disjoint, allocated planes. Reject invalid
// shape/stride/length before constructing slices or writing any state.
#[no_mangle]
pub unsafe extern "C" fn vox_step(ap:*mut u8,an:usize,fp:*mut u8,fn_:usize,sp:*mut u32,sn:usize,wp:*mut u8,wn:usize,acp:*const u8,acn:usize,np:*mut u8,nn:usize,tick:u32,seed:u32,passes:u32,w:i32,h:i32,d:i32,sy:i32,sz:i32)->u64{
    if [w,h,d].iter().any(|&v|v<16||v%16!=0||v>16128)||tick==0||!(1..=4).contains(&passes){return REJECT}
    let n=w as u64*h as u64*d as u64;if n>4128768||sy!=w||sz as i64!=w as i64*h as i64{return REJECT}
    let n=n as usize;let c=n/4096;
    if an!=n||fn_!=n||sn!=n||wn!=n||acn!=c||nn!=c{return REJECT}
    if ap.is_null()||fp.is_null()||sp.is_null()||wp.is_null()||acp.is_null()||np.is_null()||sp as usize%4!=0{return REJECT}
    let mut ranges=[(ap as usize,n),(fp as usize,n),(sp as usize,n*4),(wp as usize,n),(acp as usize,c),(np as usize,c)];
    ranges.sort_unstable();if ranges.windows(2).any(|r|r[0].0.checked_add(r[0].1).map_or(true,|end|end>r[1].0)){return REJECT}
    let a=slice::from_raw_parts_mut(ap,n);let f=slice::from_raw_parts_mut(fp,n);let seen=slice::from_raw_parts_mut(sp,n);
    let wet=slice::from_raw_parts_mut(wp,n);let awake=slice::from_raw_parts(acp,c);let next=slice::from_raw_parts_mut(np,c);
    let shape=Shape{w,h,d,p:sz,cx:w>>4,cy:h>>4,cz:d>>4};
    next.fill(0);let active=awake.iter().map(|&v|v as u64).sum::<u64>();if active==0{return 0}
    let mut moved=0u64;let mut eroded=0u64;
    shape.scan(tick,awake,next,|x,y,z,i,next|{
        let m=a[i];if seen[i]==tick||(m!=2&&m!=4){return}
        let b=i-w as usize;
        if m==4 {
            let mut contact=f[b]>48||f[i+w as usize]>48;let mut open=a[b]==0;
            for (dx,dz) in DIR {let j=shape.idx(x+dx,y,z+dz);contact|=f[j]>48;open|=a[j]==0;}
            if contact&&open {wet[i]=wet[i].wrapping_add(1);if wet[i]>=5 {a[i]=2;eroded+=1;moved+=1;wet[i]=0;}shape.wake(next,x,y,z);}
            else{wet[i]=0;}
            return
        }
        let (mut to,mut nx,mut nz)=(None,x,z);
        if a[b]==0{to=Some(b)}
        else{
            let order=direction(x,y,z,seed.wrapping_add(tick.wrapping_mul(29)));
            for k in 0..4 {let (dx,dz)=DIR[(order+k)&3];let xx=x+dx;let zz=z+dz;
                if !shape.interior(xx,zz){continue}
                let j=shape.idx(xx,y,zz);if a[j]==0&&a[j-w as usize]==0{to=Some(j-w as usize);nx=xx;nz=zz;break}
            }
        }
        if let Some(j)=to{a[j]=2;a[i]=0;f[i]=f[j];f[j]=0;seen[i]=tick;seen[j]=tick;moved+=1;shape.wake(next,x,y,z);shape.wake(next,nx,y-1,nz);}
    });
    for pass in 0..passes{
        shape.scan(tick.wrapping_add(pass),awake,next,|x,y,z,i,next|{
            let mut amount=f[i]as i32;if amount==0{return}
            let b=i-w as usize;if a[b]==0&&f[b]<255{
                let q=amount.min(255-f[b]as i32);f[b]+=q as u8;amount-=q;f[i]=amount as u8;moved+=1;
                shape.wake(next,x,y,z);shape.wake(next,x,y-1,z);
            }
            if amount<=3{return}
            let head=(f[i+w as usize]as i32)>>2;
            let order=direction(x,y,z,seed.wrapping_add(tick.wrapping_mul(29)).wrapping_add(pass*7));
            for k in 0..4 {if amount<=3{break}
                let (dx,dz)=DIR[(order+k)&3];let nx=x+dx;let nz=z+dz;if !shape.interior(nx,nz){continue}
                let j=shape.idx(nx,y,nz);if a[j]!=0||f[j]>=255{continue}
                let diff=amount+head-f[j]as i32-((f[j+w as usize]as i32)>>2);if diff<=5{continue}
                let cap=255-f[j]as i32;let mut q=amount.min(cap).min(96).min(diff>>1);
                if a[j-w as usize]==0&&f[j-w as usize]<160{q=amount.min(cap).min(112).min(q.max(amount>>1))}
                if q<=2{continue}
                f[j]+=q as u8;amount-=q;f[i]=amount as u8;moved+=1;shape.wake(next,x,y,z);shape.wake(next,nx,y,nz);
            }
        });
    }
    moved|(eroded<<24)|(active<<48)
}
