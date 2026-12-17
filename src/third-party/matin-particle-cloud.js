/*
Adapted from MatinOboodi/Satoru_Gojo-Cursed-Technique, indexx.html
https://github.com/MatinOboodi/Satoru_Gojo-Cursed-Technique/blob/main/indexx.html (source blob 3d70ca1f1735e32d4778f64c3e0ff5cdc845523f)
Source: https://github.com/MatinOboodi/Satoru_Gojo-Cursed-Technique
Original target generation and phase math retained; integration uses the game clock,
world scaling, and the existing game compositor. No webcam or UI imported.

MIT License

Copyright (c) 2026 Matin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
import * as THREE from 'three';

export function createMatinParticleCloud(parent){
const COUNT=24000;
const geometry=new THREE.BufferGeometry();
const positions=new Float32Array(COUNT*3), colors=new Float32Array(COUNT*3), sizes=new Float32Array(COUNT);
const targetPositions=new Float32Array(COUNT*3), targetColors=new Float32Array(COUNT*3),targetSizes=new Float32Array(COUNT);
geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
geometry.setAttribute('color',new THREE.BufferAttribute(colors,3).setUsage(THREE.DynamicDrawUsage));
geometry.setAttribute('size',new THREE.BufferAttribute(sizes,1).setUsage(THREE.DynamicDrawUsage));
const material=new THREE.PointsMaterial({size:.35*.28*1.6,vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false});
const particles=new THREE.Points(geometry,material);particles.frustumCulled=false;particles.renderOrder=14;particles.visible=false;parent.add(particles);
let purplePhase=0, accumulated=0;
const bloomPass={strength:5.5}; // original strength values are exposed to the game compositor

function generatePurpleTargets() {

    for (
        let i = 0;
        i < COUNT;
        i++
    ) {

        const side =
            i % 2 === 0
                ? -1
                : 1;


        const radius =
            Math.random() * 7;

        const angle =
            Math.random() *
            Math.PI * 2;


        // Blue starts LEFT

        // Red starts RIGHT

        const x =
            side * (
                15 +
                Math.random() * 23
            );


        targetPositions[
            i * 3
        ] =
            x;

        targetPositions[
            i * 3 + 1
        ] =
            Math.cos(angle) *
            radius;

        targetPositions[
            i * 3 + 2
        ] =
            Math.sin(angle) *
            radius;


        if (
            side < 0
        ) {

            // BLUE

            targetColors[
                i * 3
            ] = 0.05;

            targetColors[
                i * 3 + 1
            ] = 0.35;

            targetColors[
                i * 3 + 2
            ] = 1.0;

        }

        else {

            // RED

            targetColors[
                i * 3
            ] = 1.0;

            targetColors[
                i * 3 + 1
            ] = 0.02;

            targetColors[
                i * 3 + 2
            ] = 0.02;

        }


        targetSizes[i] =
            1.5 +
            Math.random() * 1.5;
    }

}


// =====================================================
// PURPLE COLLISION
// =====================================================

function animatePurple(elapsed) {


    // =================================================
    // PHASE 1
    // BLUE + RED MOVE TOWARD CENTER
    // =================================================

    if (
        elapsed < 1.7
    ) {

        purplePhase = 1;


        const progress =
            elapsed / 1.7;

        const smooth =
            progress *
            progress *
            (3 - 2 * progress);


        for (
            let i = 0;
            i < COUNT;
            i++
        ) {

            const side =
                i % 2 === 0
                    ? -1
                    : 1;


            const startX =
                side *
                (
                    38 +
                    (i % 17)
                );


            const x =
                THREE.MathUtils.lerp(
                    startX,
                    0,
                    smooth
                );


            targetPositions[
                i * 3
            ] =
                x;


            const radius =
                5 +
                Math.sin(
                    elapsed * 8 +
                    i
                ) * 2;

            const angle =
                i * 0.12 +
                elapsed * 5;


            targetPositions[
                i * 3 + 1
            ] =
                Math.cos(angle) *
                radius;

            targetPositions[
                i * 3 + 2
            ] =
                Math.sin(angle) *
                radius;


            // Blue

            if (
                side < 0
            ) {

                targetColors[
                    i * 3
                ] = 0.05;

                targetColors[
                    i * 3 + 1
                ] = 0.35;

                targetColors[
                    i * 3 + 2
                ] = 1.0;

            }

            // Red

            else {

                targetColors[
                    i * 3
                ] = 1.0;

                targetColors[
                    i * 3 + 1
                ] = 0.02;

                targetColors[
                    i * 3 + 2
                ] = 0.02;

            }

            targetSizes[i] =
                1.5 +
                Math.random() * 1.5;
        }

    }


    // =================================================
    // PHASE 2
    // COLLISION
    // =================================================

    else if (
        elapsed < 2.05
    ) {

        purplePhase = 2;


        const progress =
            (elapsed - 1.7) /
            0.35;


        const shake =
            (1 - progress) * 5;


        for (
            let i = 0;
            i < COUNT;
            i++
        ) {

            const angle =
                Math.random() *
                Math.PI * 2;

            const radius =
                Math.random() *
                shake;


            targetPositions[
                i * 3
            ] =
                Math.cos(angle) *
                radius;

            targetPositions[
                i * 3 + 1
            ] =
                Math.sin(angle) *
                radius;

            targetPositions[
                i * 3 + 2
            ] =
                (Math.random() - 0.5) *
                radius;


            // Mix blue + red
            // into purple

            targetColors[
                i * 3
            ] =
                0.55 +
                Math.random() * 0.25;

            targetColors[
                i * 3 + 1
            ] =
                0.05 +
                Math.random() * 0.25;

            targetColors[
                i * 3 + 2
            ] =
                1.0;


            targetSizes[i] =
                2 +
                Math.random() * 5;
        }


        bloomPass.strength =
            8.0;
    }


    // =================================================
    // PHASE 3
    // PURPLE EXPLOSION
    // =================================================

    else {

        purplePhase = 3;


        const power =
            Math.min(
                (elapsed - 2.05) *
                3,
                8
            );


        for (
            let i = 0;
            i < COUNT;
            i++
        ) {

            const theta =
                Math.random() *
                Math.PI * 2;

            const phi =
                Math.acos(
                    2 *
                    Math.random() -
                    1
                );


            const radius =
                power *
                (
                    2 +
                    Math.random() * 5
                );


            targetPositions[
                i * 3
            ] =
                Math.sin(phi) *
                Math.cos(theta) *
                radius;

            targetPositions[
                i * 3 + 1
            ] =
                Math.sin(phi) *
                Math.sin(theta) *
                radius;

            targetPositions[
                i * 3 + 2
            ] =
                Math.cos(phi) *
                radius;


            targetColors[
                i * 3
            ] =
                0.55 +
                Math.random() * 0.35;

            targetColors[
                i * 3 + 1
            ] =
                0.05 +
                Math.random() * 0.2;

            targetColors[
                i * 3 + 2
            ] =
                1.0;


            targetSizes[i] =
                1.5 +
                Math.random() * 4;
        }


        bloomPass.strength =
            5.5;
    }

}

function reset(){
  generatePurpleTargets();positions.set(targetPositions);colors.set(targetColors);sizes.set(targetSizes);
  particles.rotation.set(0,0,0);particles.scale.setScalar(.28);particles.visible=true;purplePhase=0;accumulated=0;bloomPass.strength=5.5;
  for(const k of ['position','color','size'])geometry.attributes[k].needsUpdate=true;
}
function update(dt,elapsed,fade,scale=.28){
  if(!particles.visible)return;
  // Keep target update at 30 Hz while interpolation remains frame-rate independent.
  accumulated+=dt;if(accumulated>=1/30){animatePurple(elapsed);accumulated%=1/30;}
  const alpha=1-Math.pow(.88,Math.max(0,dt)*60);
  for(let i=0;i<COUNT*3;i++){positions[i]+=(targetPositions[i]-positions[i])*alpha;colors[i]+=(targetColors[i]-colors[i])*alpha;}
  for(let i=0;i<COUNT;i++)sizes[i]+=(targetSizes[i]-sizes[i])*alpha;
  geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;geometry.attributes.size.needsUpdate=true;
  particles.rotation.z+=.08*dt*60;particles.rotation.y+=.04*dt*60;
  particles.scale.setScalar(scale*(purplePhase>=2?1+Math.sin(elapsed*12)*.15:1));
  material.size=.35*scale*1.6; // compensate for the game's wider cinematic cameramaterial.opacity=fade;
}
return {particles,reset,update,get bloom(){return bloomPass.strength;},hide(){particles.visible=false;},dispose(){particles.removeFromParent();geometry.dispose();material.dispose();}};
}
