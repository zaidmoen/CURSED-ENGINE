// Survival tuning lives here; no presentation or rendering dependencies.
export const WAVE_COUNTS=Object.freeze([45,75,110,150,210,280,370,470,590,730,900,1100,1350,1650,2000]);
export const MAX_ALIVE=500;
export const SPELL_POWER=Object.freeze({
  fire:{base:66,charge:105,radius:3.0,chargeRadius:4.2},
  frost:{dps:42,slow:1.5}, wind:{dps:31,push:9},
  explosion:{damage:240,radius:22,fusionDamage:385,fusionRadius:35},
  singularity:{dps:34,core:110}, tornado:{dps:23,fireDps:62,frostDps:40},
  cleave:{damage:180}, meteor:{damage:210,radius:9},
  chain:{base:145,increment:2,maxTargets:80}
});
export const ENEMY=Object.freeze({
  walker:{hp:90,speed:2.0,scale:1,damage:7,windup:.34,cooldown:1.15,score:10},
  runner:{hp:58,speed:4.0,scale:1,damage:5,windup:.23,cooldown:.9,score:14},
  brute:{hp:210,speed:1.65,scale:1.35,damage:12,windup:.58,cooldown:1.5,score:35},
  titan:{hp:660,speed:1.35,scale:1.85,damage:20,windup:.85,cooldown:1.9,score:180}
});
export const ULTIMATE_LOCK=12;
export const UPGRADE_CAP=8;
export const UPGRADES=Object.freeze({power:'Power',vitality:'Vitality',focus:'Focus'});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function wavePlan(wave){
  const w=Math.max(1,Math.floor(wave));
  const n=Math.min(WAVE_COUNTS.length-1,w-1);
  return {
    total:WAVE_COUNTS[n],
    alive:Math.min(MAX_ALIVE,45+35*(w-1)),
    batch:Math.min(18,5+Math.floor((w-1)*.95)),
    interval:Math.max(.22,.74-(w-1)*.038),
    hp:1+Math.min(.95,(w-1)*.067),
    speed:1+Math.min(.25,(w-1)*.018),
    damage:1+Math.min(.6,(w-1)*.042),
    runnerChance:w<2?0:Math.min(.36,.13+(w-2)*.018),
    bruteChance:w<4?0:Math.min(.19,.045+(w-4)*.011),
    titan:w%5===0,
    recover:.22,
    breakSeconds:5
  };
}
export function enemyStats(type,wave){
  const p=wavePlan(wave),s=ENEMY[type]??ENEMY.walker;
  return {...s,hp:Math.round(s.hp*p.hp),speed:s.speed*p.speed,damage:Math.round(s.damage*p.damage)};
}
export function chooseEnemy(wave,remaining,total,random){
  const plan=wavePlan(wave);
  // Exactly one titan at the head of each fifth wave, with enough room for its horde.
  if(plan.titan && remaining===total)return 'titan';
  if(random<plan.bruteChance)return 'brute';
  if(random<plan.bruteChance+plan.runnerChance)return 'runner';
  return 'walker';
}
export function ascensionFor(kills){return kills>=500?3:kills>=200?2:kills>=75?1:0;}
export function damageMultiplier(power,ascension){return (1+clamp(power,0,UPGRADE_CAP)*.13)*(1+ascension*.13);}
export function maxHealth(vitality){return 100+clamp(vitality,0,UPGRADE_CAP)*20;}
export function energyForKill(wave,focus,type,duringUltimate){
  const base=4/Math.sqrt(1+Math.max(0,wave-1)*.45);
  const weight=type==='titan'?4:type==='brute'?1.6:type==='runner'?1.1:1;
  return base*weight*(1+.12*clamp(focus,0,UPGRADE_CAP))*(duringUltimate ? .18 : 1);
}
export function killScore(type,combo){return Math.round((ENEMY[type]??ENEMY.walker).score*(1+Math.min(2,Math.floor(combo/20)*.25)));}
