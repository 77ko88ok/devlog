# Bevyでワールドを扱う

## 3D カメラ
- https://bevy.org/examples/movement/physics-in-fixed-timestep/
- https://gafferongames.com/post/fix_your_timestep/
- https://github.com/Hattiffnat/bevy_third_person_camera_2
  
## アセット
### glb読み込み
- https://bevy.org/examples/gltf/load-gltf/

## ECS
- https://bevy.org/learn/quick-start/getting-started/apps/
- DefaultPluginsはアプリケーションに「イベントループ」を追加する
- アプリのECSスケジュールは、「フレーム」ごとに1回ループで実行される
- ほとんどのアプリではある種の「グローバルにユニーク」なデータも必要。
- Bevy ECSでは、リソーストレイトを使用して、グローバルにユニークなデータを表す。
- ResおよびResMutポインターは、リソースへの読み取りおよび書き込みアクセスを提供する。
- bevyでは、.insert_resource()でリソースを組み込む。
- 

## 物理エンジン
- Rapier
    - https://github.com/dimforge/rapier/tree/master/bindings/bevy_rapier
    - https://rapier.rs/docs/user_guides/rust/getting_started
    - https://rapier.rs/docs/user_guides/bevy_plugin/getting_started_bevy/
- Avian
    - https://github.com/avianphysics/avian

## プロシージャ生成
- https://github.com/bones-ai/rust-procedural-world
- https://github.com/manankarnik/bevy_generative

### bevyに限らないプロシージャ生成
- Diamond-Square, Fault Formation, Hill Algorithm, Particle Deposition [Random Lines, Circles and Falling Sand: 4 Ways to Build Terrain](https://www.youtube.com/watch?v=LA3539Y50Qo)

## 公式サイトの例
- https://bevy.dokyumento.jp/assets/#apps
    - -> bevy.dokyumento.jpはbevy0.16から更新されていない
