import {
  ACESFilmicToneMapping, Color, FogExp2, HemisphereLight, InstancedMesh, Mesh, PCFShadowMap,
  PerspectiveCamera, Scene, SpotLight, WebGLRenderer,
} from 'three';

export class Rendering {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  private readonly key = new SpotLight(0xffb983, 170, 62, Math.PI / 3, 0.8, 1.4);

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(0x0d1825);
    this.scene.fog = new FogExp2(0x111d2a, 0.017);
    this.scene.add(new HemisphereLight(0xa9c9ef, 0x415452, 2.25));
    this.key.position.set(-7, 13, 6);
    this.key.target.position.set(0, 0, -5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.normalBias = 0.035;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 44;
    this.scene.add(this.key, this.key.target);
  }

  resize(camera: PerspectiveCamera, quality: boolean) {
    const canvas = this.renderer.domElement;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality ? 1.75 : 1));
    this.renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    this.renderer.shadowMap.enabled = quality;
  }

  dispose() {
    this.scene.traverse(object => {
      if (!(object instanceof Mesh)) return;
      if (object instanceof InstancedMesh) object.dispose();
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    });
    this.key.shadow.dispose();
    this.renderer.dispose();
  }
}
