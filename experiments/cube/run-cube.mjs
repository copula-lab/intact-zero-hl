import load from 'mujoco-js'
import {seeded} from './src/challenge.js'
import {SolveCell} from './src/solve-cell.js'
const [depth='5',seed='1587314219',mode='solve',...coords]=process.argv.slice(2)
if(![3,5,8].includes(+depth)||!Number.isInteger(+seed)||+seed<0||+seed>4294967295||
   !['mix','solve'].includes(mode)||coords.length&&
   (coords.length!==3||!coords.every((s,i)=>Number.isFinite(+s)&&Math.abs(+s)<=[25,25,6][i]))){
  throw Error('Usage: node run-cube.mjs [3|5|8] [seed] [solve|mix] [x_mm y_mm yaw_deg]')
}
const start=coords.length?[coords[0]/1000,coords[1]/1000,coords[2]*Math.PI/180]:undefined
const mj=await load()
const sim=new SolveCell(mj,'JEPA',seeded(seed),+depth,{mix:mode==='mix',start})
try{
  console.log('Initial XYZ (mm)',Array.from(sim.p[0],v=>+(1000*v).toFixed(2)))
  console.log('Scramble',sim.scramble.join(' '))
  let n=0,reported=false
  while(!sim.done){
    sim.advance(100)
    if(sim.mixed&&!reported){
      console.log('Solution',sim.moves.slice(sim.mix).join(' '))
      reported=true
    }
    if(n<sim.history.length){
      const h=sim.history[n++]
      console.log(h.time.toFixed(2)+' s',h.move,(h.angle*180/Math.PI).toFixed(2)+'°',h.contact*2+' ms loaded',sim.uniform+'/6')
    }
  }
  console.log(sim.success?'Solved':sim.failed||'Failed release checks',sim.time.toFixed(2)+' s')
  if(!sim.success)process.exitCode=1
}finally{sim.dispose()}
