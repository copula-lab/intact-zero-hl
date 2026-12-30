// Face order and reading directions for the unfolded net. +Z is up, -Y is front.
// A move is clockwise when viewed from outside that face.
export const faces='URFDLB'
export const normals=[[0,0,1],[1,0,0],[0,-1,0],[0,0,-1],[-1,0,0],[0,1,0]]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const right=[[1,0,0],[0,1,0],[1,0,0],[1,0,0],[0,-1,0],[-1,0,0]]
export const solved=Array.from(faces,f=>f.repeat(9)).join('')
const sites=normals.flatMap((n,i)=>Array.from({length:9},(_,j)=>{
  const r=right[i],up=cross(n,r)
  return [n.map((x,k)=>x+r[k]*(j%3-1)+up[k]*(1-Math.floor(j/3))),n]
}))
const permutations=new Map()
export function turns(move){return move[1]==='2'?2:move[1]==="'"?-1:1}
for(const [i,n] of normals.entries()){
  const spin=v=>cross(v,n).map((x,k)=>x+n[k]*dot(n,v))
  const dest=sites.map(([p,v])=>{
    const next=dot(p,n)===1?[spin(p),spin(v)]:[p,v]
    return sites.findIndex(site=>String(site)===String(next))
  })
  let src=sites.map((_,j)=>j)
  for(const suffix of ['', '2', "'"]){
    src=src.map(j=>dest.indexOf(j))
    permutations.set(faces[i]+suffix,src)
  }
}
export function rotate(state,move){
  const perm=permutations.get(move)
  if(!perm)throw Error('Invalid face move')
  let out=''
  for(let j=0;j<54;j++)out+=state[perm[j]]
  return out
}
export function countFaces(state){
  return Array.from(faces,(_,i)=>new Set(state.slice(i*9,i*9+9)).size===1).filter(Boolean).length
}
export function scramble(random,length){
  const moves=[]
  for(let i=0;i<length;i++){
    const available=Array.from(faces).filter(f=>!i||faces.indexOf(f)%3!==faces.indexOf(moves[i-1][0])%3)
    moves.push(available[Math.floor(random()*available.length)]+['',"'","2"][Math.floor(random()*3)])
  }
  return moves
}
// Bidirectional breadth-first search, bounded to short physical experiments.
// Only the 54 stickers enter search. Each edge costs one physical layer turn.
const edges=Array.from(permutations.keys())
const inverse=m=>m[0]+(m[1]==='2'?'2':m[1]?'':"'")
export function solve(stickers){
  if(stickers===solved)return []
  const side=s=>({seen:new Map([[s,[]]]),front:[s]})
  const start=side(stickers),goal=side(solved)
  for(let i=0;i<8;i++){
    const [a,b]=i%2?[goal,start]:[start,goal],next=[]
    for(const s of a.front){
      const path=a.seen.get(s)
      for(const m of edges){
        if(path.at(-1)?.[0]===m[0])continue
        const t=rotate(s,m)
        if(a.seen.has(t))continue
        const steps=path.concat(m)
        if(b.seen.has(t)){
          const pair=[steps,b.seen.get(t)]
          const [left,right]=i%2?pair.reverse():pair
          return left.concat(right.slice().reverse().map(inverse))
        }
        a.seen.set(t,steps)
        next.push(t)
      }
    }
    a.front=next
  }
  throw Error('Sticker state is beyond the eight-turn search limit')
}
