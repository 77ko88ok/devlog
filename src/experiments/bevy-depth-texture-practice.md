# bevy-custom-phase-itemの写経
Bevyの公式例[depth to texture]()<br>
の[写経]()<br>
の学習記録

以下の各項目とモジュール分割は個人的な実装<br>
解説はnemotron 3.5 super VLを使用<br>
※weslの解説はgemeni notebookを使用

## main
```rust

// ============================================================================
// src/main_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`src/main.rs` を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod main_annotated;` とは
// しません）。元の `src/main.rs` と比較・参照用として保持します。
//
// ご要望に従い、`// 主実装` より後の本実装部分（`fn main` の Bevy アプリ
// 構築・レンダーサブアプリ設定・実行）を重点的に解説しています。
// それ以前のインポートやデバッグ機能追加についても、簡潔に注釈を
// 付与しています。
//
// ============================================================================

use bevy_depth_texture::*;

// --- モジュール宣言 ---
// このクレート内のサブモジュールを宣言。それぞれ対応する `_annotated.rs`
// はビルドには組み込まれず、元のモジュールが使用されます。
mod setup;
use setup::{
    world_setup,
};

mod render;
use render::{
    DemoDepthTexture,
    ShowDepthTextureMaterial,
    copy_depth_texture_system,
};

mod world;
use world::{
    cube::{
        rotate_cube,
    },
    camera::{
        draw_camera_gizmo,
        move_camera,
    }
};

// --- デバッグ用機能（feature = "debug" のときのみ有効）---
// `Cargo.toml` の `[features] debug = ["dep:bevy-inspector-egui"]` により、
// `cargo run --features debug` でログ出力とエディター（WorldInspector）が
// 有効になります。
#[cfg(feature = "debug")]
use bevy::log::{
    LogPlugin,
};
// `bevy_inspector_egui` は Bevy 0.20 では `0.38` 系。EGUI ベースの
// ワールドインスペクターで、実行中の ECS ワールドを GUI で閲覧・編集。
#[cfg(feature = "debug")]
use bevy_inspector_egui::{bevy_egui::EguiPlugin, quick::WorldInspectorPlugin};

// ============================================================================
// fn main — Bevy アプリの構築と実行
// ============================================================================

fn main() {
    // --- 1. Bevy アプリのインスタンス化 ---
    // `App::new()` で Bevy のアプリケーション本体を作成。
    // Bevy は ECS（エンティティ・コンポーネント・システム）ベースで、
    // アプリは複数の「ワールド」（メインワールドとレンダーワールド）を
    // 持ちます。
    let mut app = App::new();

    // --- 2. デフォルトプラグイン（デバッグ時） ---
    // `#[cfg(feature = "debug")]` で条件付きコンパイル。
    // `DefaultPlugins` は Bevy の標準プラグインセット（ウィンドウ、入力、
    // アセット、レンダーなど）をまとめたもの。
    // `.set(LogPlugin {...})` でログフィルタをカスタマイズ。
    // `wgpu=3, bevy_render=3, bevy_ecs=3` はログレベル（0-5 または
    // off/error/warn/info/debug/trace）。ここではレンダー・ECS 関係を
    // `3`（debug）にして詳細ログを出力。
    #[cfg(feature = "debug")]
    app
    .add_plugins(
        DefaultPlugins.set(
            LogPlugin {
                filter: "wgpu=3, bevy_render=3, bevy_ecs=3".to_string(),
                ..Default::default()
            }
        ),
    )
    // EGUI プラグインとワールドインスペクターを追加。
    // `EguiPlugin`: EGUI 描画基盤。
    // `WorldInspectorPlugin`: 実行中のエンティティ・コンポーネント・
    // リソースを GUI で検査・編集できるデバッグツール。
    .add_plugins(EguiPlugin::default())
    .add_plugins(WorldInspectorPlugin::default());

    // --- 2'. デフォルトプラグイン（リリース時 / デバッグ無効時） ---
    // デバッグ機能を使わない場合は、ログ・インスペクターなしの
    // `DefaultPlugins` のみを追加。
    #[cfg(not(feature = "debug"))]
    app.add_plugins(DefaultPlugins);

    // ========================================================================
    // 【本実装】Bevy アプリにこのサンプル固有のプラグイン・リソース・
    // システムを登録する部分
    // ========================================================================

    // --- MaterialPlugin の登録 ---
    // `ShowDepthTextureMaterial` を Bevy のマテリアルシステムに登録。
    // `AsBindGroup` を派生したマテリアル型に対し、シェーダーとのバインド
    // グループ紐付けやパイプライン特殊化を自動処理するプラグイン。
    // これにより、`MeshMaterial3d(ShowDepthTextureMaterial)` を持つエンティティ
    // がレンダリング可能になる。
    app.add_plugins(MaterialPlugin::<ShowDepthTextureMaterial>::default())

    // --- ExtractResourcePlugin の登録 ---
    // `DemoDepthTexture` リソースを「メインワールド」から「レンダーワールド」
    // （RenderApp）へ毎フレーム抽出（Extract）するプラグインを登録。
    //
    // 【あなたの疑問への回答】
    // 「ExtractResourcePluginでDemoDepthTextureをトレイトする必要があるのか？
    // DemoDepthTextureのままではだめなのか？」
    //
    // → `ExtractResourcePlugin::<T>` は、型 `T` が `ExtractResource<RenderApp>`
    //    トレイトを実装していることを前提とします（トレイト境界により
    //    コンパイル時に保証）。
    //    理由：レンダーワールドはメインワールドとは別の `World` インスタンス
    //    であり、メインワールドのリソースをそのまま参照できません。
    //    `ExtractResource` トレイトの `extract_resource()` で、レンダーワールド
    //    側にコピー・変換した値を生成する必要があるためです。
    //    `DemoDepthTexture` は `Handle<Image>`（ハンドル＝内部ID）を持つだけなので
    //    `clone()` は軽量（テクスチャ実体は複製されない）であり、抽出に
    //    適しています。
    //    したがって、`DemoDepthTexture` のままでは不十分で、
    //    `ExtractResource<RenderApp>` を実装した上でプラグインに渡す必要があります。
    //
    // `.add_plugins(...)` はメソッドチェーンで継続。
    .add_plugins(ExtractResourcePlugin::<DemoDepthTexture>::default())

    // --- リソースの初期化 ---
    // `init_resource::<DemoDepthTexture>()` で `DemoDepthTexture` リソースを
    // 初期化。内部で `FromWorld::from_world()` が呼ばれ、`src/render_annotated.rs`
    // で実装済みの `FromWorld` が深度テクスチャ (`Image`) を作成して
    // `Handle<Image>` を取得し、`DemoDepthTexture` に包んでメインワールドの
    // リソースとして登録します。
    .init_resource::<DemoDepthTexture>()

    // --- システムの登録 ---
    // `add_systems(スケジュール, システム)` で、指定スケジュールにシステムを
    // 登録。Bevy はスケジュール単位でシステムを実行順序を決定して動かす。
    //
    // `Startup`: アプリ起動時に 1 回だけ実行。シーン初期化に使用。
    // `Update`: 毎フレーム実行。ゲームロジック・カメラ移動・ギズモ更新に使用。
    .add_systems(Startup, world_setup)                                     // シーン初期化（キューブ・平面・カメラ等）
    .add_systems(Update, rotate_cube)                                       // キューブの毎フレーム回転
    .add_systems(Update, draw_camera_gizmo)                                 // 深度カメラのギズモ描画
    .add_systems(Update, move_camera);                                       // WASD で深度カメラを軌道移動

    // --- レンダーサブアプリ（RenderApp）の取得 ---
    // `app.get_sub_app_mut(RenderApp)` で、レンダリング専用のサブアプリ
    // (`RenderApp`) の可変参照を取得。
    // Bevy 0.20 では「メインアプリ」と「レンダーアプリ」が分離されており、
    // レンダリングに関するシステム（`copy_depth_texture_system` など）は
    // メインアプリではなくレンダーアプリ側のスケジュールに登録する必要がある。
    // `expect(...)` で RenderApp が存在することを前提に panic せず取得。
    let render_app = app
        .get_sub_app_mut(RenderApp)
        .expect("Render app should be present");

    // --- レンダースケジュールへのシステム登録 ---
    // `render_app.add_systems(Core3d, ...)` で、`Core3d` スケジュール（3D
    // レンダリングのメインスケジュール）に `copy_depth_texture_system` を登録。
    //
    // `.after(Core3dSystems::Prepass)`
    //   → 「深度プリパス」の後に実行。`DepthPrepass` コンポーネントを持つ
    //     カメラ（深度専用カメラ）が深度バッファを書き込んだ後でないと、
    //     コピー対象の深度テクスチャがまだ準備されていない。
    // `.before(Core3dSystems::MainPass)`
    //   → 「メインパス（通常の 3D 描画）」の前に実行。コピーした深度テクスチャを
    //     メインパスのシェーダーでサンプリングできるようにするため。
    //
    // これにより、毎フレーム：深度プリパス → 深度テクスチャコピー → メインパス
    // という順序で処理が行われる。
    render_app.add_systems(
        Core3d,
        copy_depth_texture_system
            .after(Core3dSystems::Prepass)
            .before(Core3dSystems::MainPass),
    );

    // --- アプリの実行 ---
    // `app.run()` で Bevy のメインループを開始。
    // ウィンドウイベント処理、システム実行、レンダリングを繰り返し、
    // ウィンドウが閉じられるまで実行し続ける。
    app.run();
}


```

## lib

```rust
// ============================================================================
// src/lib_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`bevy_depth_texture` クレートのルートモジュール
// (`src/lib.rs`) を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod lib_annotated;` とは
// しません）。元の `src/lib.rs` と比較・参照用として保持します。
//
// ============================================================================

// `std::f32::consts` から円周率関連の定数を再エクスポート。
// `FRAC_PI_2` (π/2)、`PI` (π) はカメラの回転・ギズモ描画で使用。
pub use std::f32::consts::{FRAC_PI_2, PI};

// Bevy の各サブクレートから、このサンプルで直接使用する型・トレイトを
// 再エクスポートし、子モジュール側で `use bevy_depth_texture::*;` 一行で
// まとめて利用できるようにしています。
//
// Bevy 0.20 では `bevy` メタクレートは機能フラグで必要な機能のみを
// 有効化します（Cargo.toml 参照: `default-features = false, features = ["3d", "ui"]`）。
pub use bevy::{

    // --- asset: アセット管理 ---
    // `RenderAssetUsages`: アセットがレンダーワールドでどう使われるかを示す用途フラグ。
    // 深度テクスチャ作成時に `RenderAssetUsages::default()` を渡します。
    asset::RenderAssetUsages,

    // --- camera: カメラ ---
    // `RenderTarget`: カメラのレンダリング先（ウィンドウ、画像、無しなど）。
    // 深度専用カメラでは `RenderTarget::None { size: ... }` を指定し、
    // カラーバッファを作成せず深度バッファのみを確保します。
    camera::RenderTarget,

    // --- color: 色 ---
    // `LIME`: CSS パレットのライム色。深度カメラのギズモ（円錐）描画に使用。
    color::palettes::css::LIME,

    // --- core_pipeline: コアレンダーパイプライン ---
    // `DepthPrepass`: 深度プリパス。レンダーターゲットを持たないカメラでも
    // 深度バッファをレンダリングするために必要なコンポーネント。
    // `schedule::Core3d`: 3D レンダリングのメインスケジュールラベル。
    // `Core3dSystems`: Core3d スケジュール内のシステムセット
    // (`Prepass`, `MainPass` など)。深度コピーシステムの実行順序指定に使用。
    core_pipeline::{prepass::DepthPrepass, schedule::Core3d, Core3dSystems},

    // --- image: 画像/テクスチャ ---
    // `ImageCompareFunction`: テクスチャサンプリング時の比較関数。
    // 深度テクスチャを `comparison` サンプラーで読む場合に指定（`Always` など）。
    // `ImageSampler`: サンプラー設定のラッパー（`Descriptor` バリアントで詳細設定）。
    // `ImageSamplerDescriptor`: サンプラーデスクリプタ（ラップモード、比較関数など）。
    image::{ImageCompareFunction, ImageSampler, ImageSamplerDescriptor},

    // --- math: 数学 ---
    // `acos`, `atan2`: 逆三角関数。球座標↔直交座標変換で使用。
    // `sin_cos`: サインとコサインを同時に計算。
    math::ops::{acos, atan2, sin_cos},

    // --- prelude: Bevy のよく使う型を一括インポート ---
    // `App`, `Plugin`, `Component`, `Resource`, `Query`, `Res`, `ResMut`, `Commands`,
    // `Transform`, `Vec3`, `Vec2`, `UVec2`, `Color`, `Mesh3d`, `MeshMaterial3d`,
    // `StandardMaterial`, `Cuboid`, `Plane3d`, `PointLight`, `Text`, `Node`, `PositionType`,
    // `px`, `Gizmos`, `GlobalTransform`, `ButtonInput`, `KeyCode`, `Time`, `Isometry3d`,
    // `Quat`, `Cone`, `Camera3d`, `Camera`, `Msaa`, `Asset`, `TypePath`, `AsBindGroup`,
    // `Handle`, `Assets`, `Image`, `FromWorld`, `ExtractResource`, `ExtractResourcePlugin`,
    // `RenderApp`, `MaterialPlugin`, `Material`, `ShaderRef` など。
    // 子モジュールではこの prelude を `use bevy_depth_texture::*;` で間接的に利用。
    prelude::*,

    // --- render: レンダリング（低レベル API） ---
    render::{

        // --- camera: レンダーワールドのカメラ情報 ---
        // `ExtractedCamera`: メインワールドの `Camera` が抽出（Extract）されて
        // レンダーワールドに反映された構造体。`order`（描画順序）などを持つ。
        // `copy_depth_texture_system` の ViewQuery で取得し、
        // 深度カメラ（order < 0）かメインカメラ（order >= 0）かを判定するのに使用。
        camera::ExtractedCamera,

        // --- extract_resource: リソースのメイン→レンダーワールド抽出 ---
        // `ExtractResource`: メインワールドのリソースをレンダーワールドへ
        // 抽出するトレイト。`FromWorld` とセットで使われることが多い。
        // `ExtractResourcePlugin`: その抽出を自動化するプラグイン。
        extract_resource::{ExtractResource, ExtractResourcePlugin},

        // --- render_asset: レンダーアセット ---
        // `RenderAssets<T>`: レンダーワールドで GPU 上にアップロード済みの
        // アセット（`GpuImage` など）を Handle から引くリソース。
        // `image_assets.get(handle.id())` で `GpuImage` 実体を取得。
        render_asset::RenderAssets,

        // --- render_resource: レンダーリソース（wgpu ラッパー） ---
        // `AsBindGroup`: マテリアルのフィールドを自動的に WGSL/WESL バインドグループ
        // にマッピングする派生マクロ。
        // `Extent3d`: テクスチャの 3 次元サイズ（width, height, depth_or_array_layers）。
        // `Origin3d`: コピー開始位置の 3D オフセット（`default()` で原点）。
        // `TexelCopyTextureInfo`: `copy_texture_to_texture` のコピー元/先を指定する構造体
        //（texture, mip_level, origin, aspect）。
        // `TextureAspect`: コピー対象のアスペクト（`All` = すべての面）。
        // `TextureDimension`: テクスチャ次元（`D2` = 2D）。
        // `TextureFormat`: テクスチャフォーマット（`Depth32Float` = 32ビット浮動小数点深度）。
        render_resource::{
            AsBindGroup, Extent3d, Origin3d, TexelCopyTextureInfo, TextureAspect, TextureDimension,
            TextureFormat,
        },

        // --- renderer: レンダーContext ---
        // `RenderContext`: レンダリング中のコマンドエンコーダなどを保持する
        // システムパラメータ。`command_encoder()` で `CommandEncoder` を取得。
        // `ViewQuery`: 現在レンダリング中のビュー（カメラ）エンティティに対する
        // クエリ。`view.into_inner()` でクエリアイテムを取り出す。
        renderer::{RenderContext, ViewQuery},

        // --- texture: テクスチャ ---
        // `GpuImage`: `Image` の GPU 側表現。`texture` フィールドに
        // wgpu の `Texture` 実体を持つ。
        texture::GpuImage,

        // --- view: ビュー関連 ---
        // `ViewDepthStencilTexture`: カメラ固有の深度ステンシルテクスチャ。
        // `texture()` メソッドで深度テクスチャ実体（wgpu::Texture 参照）を取得。
        // `copy_depth_texture_system` ではここから深度テクスチャをコピー元にする。
        view::ViewDepthStencilTexture,

        // --- RenderApp: レンダーアプリ（サブアプリ） ---
        // `RenderApp`: レンダーワールドを持つ Bevy のサブアプリ。
        // `app.get_sub_app_mut(RenderApp)` で取得し、レンダースケジュールに
        // システムを登録する。
        RenderApp,
    },

    // --- shader: シェーダー ---
    // `ShaderRef`: シェーダーアセットへの参照。`Material::fragment_shader()` の
    // 戻り値型。WESL ファイルパスを `.into()` で変換して返す。
    shader::ShaderRef,
};

```

## setup

```rust
// ============================================================================
// src/setup_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`src/setup.rs` を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod setup_annotated;` とは
// しません）。元の `src/setup.rs` と比較・参照用として保持します。
//
// 主な役割:
//  `Startup` スケジュールで実行される `world_setup` システム。キューブ、平面、
//  光、深度専用カメラ、メインカメラ、操作説明テキストをスポーンし、シーンを
//  初期化します。
//
// ============================================================================

use bevy_depth_texture::*;

use crate::render::{
    ShowDepthTextureMaterial,
    DemoDepthTexture,
    spawn_plane,
};

use crate::world::{
    cube::{
        spawn_rotating_cube,
    },
    camera::{
        spawn_depth_only_camera,
        spawn_main_camera,
        spawn_instructions,
    }
};

/// シーン初期化システム。`Startup` スケジュールに登録され、アプリ起動時に
/// 1 回だけ実行されます。
///
/// 各スポーン関数を順に呼び出し、デプス・トゥ・テクスチャのデモに必要な
/// エンティティをすべて配置します。
pub fn world_setup (

    mut commands: Commands,

    // --- アセット系リソース ---
    // `Assets<Mesh>`: メッシュアセットの管理リソース。`add()` でメッシュを登録。
    // `Assets<StandardMaterial>`: 標準マテリアル（PBR）の管理リソース。
    // `Assets<ShowDepthTextureMaterial>`: このサンプル独自の深度表示マテリアル管理。
    // `ResMut` は読み書き可能なシステムパラメータ。
    mut meshes: ResMut<Assets<Mesh>>,
    mut standard_materials: ResMut<Assets<StandardMaterial>>,
    mut show_depth_texture_materials: ResMut<Assets<ShowDepthTextureMaterial>>,

    // --- リソース参照 ---
    // `DemoDepthTexture`: 深度テクスチャコピー先ハンドルを保持。
    // `Res` は読み取り専用システムパラメータ。
    demo_depth_texture: Res<DemoDepthTexture>,

) {

    // 回転するキューブをスポーン（標準マテリアル、白、非ライトなし）。
    spawn_rotating_cube(&mut commands, &mut meshes, &mut standard_materials);

    // 深度テクスチャを貼り付けた平面をスポーン。
    spawn_plane(
        &mut commands,
        &mut meshes,
        &mut show_depth_texture_materials,
        &demo_depth_texture,
    );

    // シーン照明（ポイントライト）をスポーン。
    spawn_light(&mut commands);

    // 深度専用カメラをスポーン（order = -1、カラーバッファ無し、深度プリパス有効）。
    spawn_depth_only_camera(&mut commands);

    // メインカメラをスポーン（ウィンドウへレンダリング、デフォルトのカラーバッファ）。
    spawn_main_camera(&mut commands);

    // 操作説明テキスト（UI）をスポーン。
    spawn_instructions(&mut commands);
}

/// ポイントライトをスポーンするヘルパー関数。
///
/// `PointLight::default()` でデフォルト設定の点光源を作成し、
/// `Transform` でワールド位置 (5.0, 6.0, 7.0) に配置。
/// `commands.spawn((...))` で 1 つのエンティティに複数のコンポーネントを
/// まとめてアタッチする Bevy のビルダーパターンを使用。
fn spawn_light(commands: &mut Commands) {
    commands.spawn(
        (
            PointLight::default(),
            Transform::from_xyz(5.0, 6.0, 7.0)
        )
    );
}


```

## world/cube

```rust
// ============================================================================
// src/world/cube_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`src/world/cube.rs` を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod cube_annotated;` とは
// しません）。元の `src/world/cube.rs` と比較・参照用として保持します。
//
// 主な役割:
//  1. 回転キューブのマーカーコンポーネント (`RotatingCube`)
//  2. キューブを毎フレーム回転させるシステム (`rotate_cube`)
//  3. キューブエンティティをスポーンする関数 (`spawn_rotating_cube`)
//
// ============================================================================

use bevy_depth_texture::*;

// --- コンポーネント ---

/// 回転するキューブであることを示すマーカーコンポーネント。
///
/// データを持たないユニット構造体。`Query<&mut Transform, With<RotatingCube>>`
/// のフィルタとして使用し、キューブエンティティだけを抽出する。
#[derive(Component)]
pub struct RotatingCube;

// --- システム ---

/// キューブを毎フレーム回転させるシステム。`Update` スケジュールに登録。
///
/// `Query<&mut Transform, With<RotatingCube>>` は、`RotatingCube` コンポーネントを
/// 持つすべてのエンティティの `Transform` を可変で取得。
/// `time.delta_secs()` でフレーム間の経過秒数を得て、フレームレートに依存
/// しない一定角速度で回転させる。
pub fn rotate_cube(mut cubes: Query<&mut Transform, With<RotatingCube>>, time: Res<Time>) {

    for mut transform in &mut cubes {

        // X・Y・Z 軸周りにそれぞれ異なる角速度で回転。
        // 各軸の回転は累積され、立体的な回転運動になる。
        transform.rotate_x(1.5 * time.delta_secs());
        transform.rotate_y(1.1 * time.delta_secs());
        transform.rotate_z(-1.3 * time.delta_secs());

    }

}

/// 回転するキューブエンティティをスポーンする関数。
///
/// `world_setup` から呼ばれ、メッシュ・マテリアル・Transform・マーカーを
/// まとめてアタッチしてエンティティを生成。
pub fn spawn_rotating_cube (

    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    standard_materials: &mut Assets<StandardMaterial>,

) {

    // 立方体メッシュ（3.0×3.0×3.0）を作成し、アセットサーバーに登録。
    // `meshes.add(...)` は `Handle<Mesh>` を返す。
    let cube_handle = meshes.add(Cuboid::new(3.0, 3.0, 3.0));

    // 標準マテリアル（PBR）を作成。`base_color: Color::WHITE`（白）、
    // `unlit: false`（ライティング有効）。`..default()` で残りをデフォルト。
    let rotating_cube_material_handle = standard_materials.add(StandardMaterial {

        base_color: Color::WHITE,
        unlit: false,
        ..default()

    });

    // エンティティをスポーン。4 つのコンポーネントをまとめてアタッチ:
    // - `Mesh3d(cube_handle.clone())`: メッシュ参照
    // - `MeshMaterial3d(...)`: マテリアル参照
    // - `Transform::IDENTITY`: 位置・回転・スケール（原点、倍率1）
    // - `RotatingCube`: マーカー（rotate_cube システムのフィルタ対象）
    commands.spawn(
        (
            Mesh3d(cube_handle.clone()),
            MeshMaterial3d(rotating_cube_material_handle),
            Transform::IDENTITY,
            RotatingCube,
        )
    );

}

```

## world/camera
```rust
// ============================================================================
// src/world/camera_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`src/world/camera.rs` を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod camera_annotated;` とは
// しません）。元の `src/world/camera.rs` と比較・参照用として保持します。
//
// 主な役割:
//  1. 深度専用カメラのスポーン (`spawn_depth_only_camera`)
//  2. メインカメラのスポーン (`spawn_main_camera`)
//  3. 操作説明テキストのスポーン (`spawn_instructions`)
//  4. 深度カメラのギズモ描画 (`draw_camera_gizmo`)
//  5. 球座標によるカメラ軌道移動 (`SphericalCoordinates`, `move_camera`)
//
// ============================================================================

use bevy_depth_texture::*;

use crate::world::CAMERA_MOVEMENT_SPEED;
use crate::world::DEPTH_TEXTURE_SIZE;

/// 深度専用カメラをスポーンする関数。
///
/// 深度バッファのみをレンダリングし、カラーバッファは作成しないカメラ。
/// このカメラの深度バッファが、後でテクスチャとしてコピー・サンプリングされます。
pub fn spawn_depth_only_camera(commands: &mut Commands) {

    commands.spawn(
        (
            // --- Camera3d ---
            // 3D カメラマーカー。Bevy の 3D レンダーパイプラインがこのエンティティを
            // カメラとして認識する。
            Camera3d::default(),

            // --- Transform ---
            // カメラのワールド位置・向き。(-4.0, -5.0, 5.0) に配置し、原点を Y 軸上向きで
            // 見渡す（`looking_at`）。
            Transform::from_xyz(-4.0, -5.0, 5.0).looking_at(Vec3::ZERO, Vec3::Y),

            // --- Camera ---
            // カメラ設定。`order: -1` でメインカメラ（order >= 0）より先にレンダリング。
            // 深度プリパスを実行させるために depth-only カメラを先に描画させる必要がある。
            Camera {
                order: -1,
                ..Camera::default()
            },

            // --- RenderTarget ---
            // `RenderTarget::None { size: ... }` はカラーレンダーターゲットを作成しない
            // 指定。カラーバッファを持たないため効率的。`size` を明示的に指定しないと
            // Bevy が深度バッファのサイズを判断できないため必須。
            RenderTarget::None {
                size: UVec2::splat(DEPTH_TEXTURE_SIZE),
            },

            // --- Msaa ---
            // マルチサンプルアンチエイリアシングをオフ。深度テクスチャがマルチサンプル
            // になるとコピー処理が複雑になるため、デモではオフにする。
            Msaa::Off,

            // --- DepthPrepass ---
            // 深度プリパスコンポーネント。レンダーターゲットを持たないカメラでも
            // 深度バッファにレンダリングさせるために必要。
            // これがないと、このカメラは何も描画しない（深度バッファも書き込まれない）。
            DepthPrepass,
        )
    );

}

/// メインカメラをスポーンする関数。
///
/// ウィンドウへ通常の 3D シーンをレンダリングするカメラ。深度テクスチャ表示用
/// 平面やキューブをこちらから見ます。
pub fn spawn_main_camera(commands: &mut Commands) {

    commands.spawn(
        (
            Camera3d::default(),
            Transform::from_xyz(5.0, 2.0, 30.0).looking_at(vec3(5.0, 2.0, 0.0), Vec3::Y),
            Msaa::Off,
            // `RenderTarget` を指定しないため、デフォルトでウィンドウ（スワップチェーン）
            // へレンダリングされ、カラーバッファ＋深度バッファが自動作成される。
        )
    );

}

/// 操作説明テキスト（UI）をスポーンする関数。
///
/// ビューポート左上に「Use WASD to move the secondary camera」と表示。
pub fn spawn_instructions(commands: &mut Commands) {

    commands.spawn(
        (
            Text::new("Use WASD to move the secondary camera"),
            Node {
                position_type: PositionType::Absolute,
                top: px(12.0),
                left: px(12.0),
                ..Node::default()
            },
        )
    );

}

/// 深度カメラの向きを表すギズモ（円錐）を描画するシステム。`Update` に登録。
///
/// `Gizmos` は Bevy のデバッグ描画機能で、一時的な 3D プリミティブを描画する。
pub fn draw_camera_gizmo(

    // `Query<(&Camera, &GlobalTransform)>`: 全カメラエンティティから
    // `Camera`（order など）と `GlobalTransform`（ワールド変換）を読み取り。
    cameras: Query<(&Camera, &GlobalTransform)>,
    mut gizmos: Gizmos

) {

    for (camera, transform) in &cameras {

        // `Camera.order` が 0 以上ならメインカメラなので、ギズモ描画対象から除外。
        // 深度カメラ（order < 0）のみギズモを描画。
        if camera.order >= 0 {
            continue;
        }

        // `gizmos.primitive_3d`: 3D プリミティブを描画。
        // ここでは `Cone`（円錐）でカメラの視錐体の向きを視覚化。
        gizmos.primitive_3d(

            &Cone {
                radius: 1.0,
                height: 3.0,
            },

            // `Isometry3d::new(translation, rotation)`: 等変変換（回転＋並進）。
            // 円錐はデフォルトで +Y 軸方向を向くため、カメラは +Z 軸方向を見る
            // 仕様に合わせて X 軸周りに π/2 回転させて向きを補正。
            Isometry3d::new(

                transform.translation(),

                transform.rotation() * Quat::from_rotation_x(FRAC_PI_2)

            ),

            LIME, // 描画色（ライム）

        );

    }

    // 課題：`->` は何になるか？ → `Gizmos` は `&mut` 参照としてシステムパラメータに
    // 取り、戻り値は `()`（ユニット型）。
}

/// 直交座標から球座標（半径・仰角・方位角）へ変換する構造体。
///
/// カメラを立方体の周りで軌道移動させるために使用。Y 軸を上とする数学的な
/// 球座標 convention を採用。
#[derive(Clone, Copy, Debug)]
struct SphericalCoordinates {
    radius: f32,      // 半径（ワールド単位の距離）
    inclination: f32, // 仰角（緯度）。0 = 下、π/2 = 水平、π = 上
    azimuth: f32,     // 方位角（経度）
}

impl SphericalCoordinates {

    /// 直交座標 (`Vec3`) から球座標に変換。
    fn from_cartesian(p: Vec3) -> SphericalCoordinates {

        let radius = p.length() ;

        SphericalCoordinates {

            radius,
            inclination: acos(p.y / radius), // Y 成分から仰角を計算（acos は math::ops から）
            azimuth: atan2(p.z, p.x)         // X-Z 平面から方位角を計算（atan2 は math::ops から）

        }

    }

    /// 球座標から直交座標 (`Vec3`) に変換。
    fn to_cartesian(self) -> Vec3 {

        let (sin_inclination, cos_inclination) = sin_cos(self.inclination); // 同時に計算
        let (sin_azimuth, cos_azimuth) = sin_cos(self.azimuth);

        self.radius
            * vec3(
                sin_inclination * cos_azimuth, // X
                cos_inclination,               // Y
                sin_inclination * sin_azimuth, // Z
            )

    }

}

/// 深度カメラを WASD で軌道移動させるシステム。`Update` に登録。
///
/// `Camera.order < 0` のカメラのみ対象。球座標を増減させて直交座標に戻し、
/// 原点を向き直すことで、立方体の周りをカメラが回るように見せます。
pub fn move_camera(

    // `Query<(&Camera, &mut Transform)>`: カメラとその可変 Transform を取得。
    // `mut cameras` はイテレータ自体を可変にするため（Transform を変更するため）。
    mut cameras: Query<(&Camera, &mut Transform)>,

    // `Res<ButtonInput<KeyCode>>`: キーボード入力状態。
    keyboard: Res<ButtonInput<KeyCode>>,

    // `Res<Time>`: フレーム時間。`delta_secs()` で前フレームからの経過秒数を取得。
    time: Res<Time>

) {

    for (camera, mut transform) in &mut cameras {

        // メインカメラ（order >= 0）は移動対象外。
        if camera.order >= 0 {
            continue;
        }

        // 現在のカメラ位置を球座標に変換。
        let mut spherical_coords
            = SphericalCoordinates::from_cartesian(transform.translation);

        let mut changed = false;

        // W: 仰角を減らす（カメラを下方向へ移動）
        if keyboard.pressed(KeyCode::KeyW) {

            spherical_coords.inclination
                -= time.delta_secs() * CAMERA_MOVEMENT_SPEED;

            changed = true;

        }

        // S: 仰角を増やす（カメラを上方向へ移動）
        if keyboard.pressed(KeyCode::KeyS) {

            spherical_coords.inclination
                += time.delta_secs() * CAMERA_MOVEMENT_SPEED;

            changed = true;

        }

        // A: 方位角を増やす（反時計回りに回転）
        if keyboard.pressed(KeyCode::KeyA) {

            spherical_coords.azimuth
                += time.delta_secs() * CAMERA_MOVEMENT_SPEED;

            changed = true;

        }

        // D: 方位角を減らす（時計回りに回転）
        if keyboard.pressed(KeyCode::KeyD) {

            spherical_coords.azimuth
                -= time .delta_secs() * CAMERA_MOVEMENT_SPEED;

            changed = true;

        }

        // 何かキーが押されていたら、仰角をクランプして直交座標に戻し、
        // カメラの Transform を更新し原点を見渡すように向きを設定。
        if changed {

            spherical_coords.inclination
                = spherical_coords.inclination.clamp(0.01, PI - 0.01); // 上下の Extremum を避ける

            transform.translation = spherical_coords.to_cartesian();

            transform.look_at(Vec3::ZERO, Vec3::Y);

        }

    }

}

```

## render
```rust
// ============================================================================
// src/render_annotated.rs
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。`src/render.rs` を注釈付きで解説したファイルです。
//
// このファイルはビルドには組み込まれません（`mod render_annotated;` とは
// しません）。元の `src/render.rs` と比較・参照用として保持します。
//
// 主な役割:
//  1. 深度テクスチャを表示するマテリアル (`ShowDepthTextureMaterial`) の定義
//  2. 深度バッファのコピー元ハンドルを保持するリソース (`DemoDepthTexture`) の定義
//  3. 深度テクスチャを GPU メモリ間でコピーするシステム (`copy_depth_texture_system`)
//  4. 深度テクスチャを貼り付けた平面をスポーンする関数 (`spawn_plane`)
//  5. `DemoDepthTexture` の `FromWorld`（レンダーワールド初期化）と
//     `ExtractResource<RenderApp>`（メイン→レンダーワールド抽出）の実装
//
// ============================================================================

use bevy_depth_texture::*;

use crate::world::DEPTH_TEXTURE_SIZE;

// WESL シェーダーアセットパス。`ShowDepthTextureMaterial::fragment_shader()` で
// 返され、レンダーパイプラインがこのシェーダーを断片シェーダーとして使用。
// 元の公式例は `show_depth_texture_material.wesl` ですが、本リポジトリでは
// `_annotated` 版のシェーダーを参照するようにパスが変更されています。
static SHADER_ASSET_PATH: &str = "shaders/show_depth_texture_material_annotated.wesl";

/// 深度テクスチャの内容を描画するマテリアル。
///
/// このマテリアルは平面に貼り付けられ、シェーダー内で深度テクスチャを
/// サンプリングして深度値に基づく色を出力します。
///
/// `#[derive(AsBindGroup)]` により、構造体の各フィールドが自動的に
/// バインドグループ（`@group(2)` など）にマッピングされ、シェーダーから
/// アクセス可能になります（Bevy の Material システム標準の仕組み）。
#[derive(Clone, Debug, Asset, TypePath, AsBindGroup)]
pub struct ShowDepthTextureMaterial {
    /// バインドスロット 0: 深度テクスチャ。
    ///
    /// `sample_type = "depth"` は、このテクスチャが深度テクスチャであることを
    /// 示し、シェーダーでは `texture_depth_2d` として扱われます。
    /// `Option<Handle<Image>>` なので、テクスチャが未設定の場合も許容します。
    #[texture(0, sample_type = "depth")]
    /// バインドスロット 1: サンプラー。
    ///
    /// `sampler_type = "comparison"` は比較サンプラーを指定し、深度比較
    ///（`textureSampleCompare`）に対応します。深度テクスチャをサンプリング
    /// する際に必須の設定です。
    #[sampler(1, sampler_type = "comparison")]
    depth_texture: Option<Handle<Image>>,
}

/// `Material` トレイトを実装し、このマテリアルを Bevy のレンダーパイプラインで
/// 使用可能にします。
impl Material for ShowDepthTextureMaterial {
    /// 断片シェーダー（フラグメントシェーダー）のアセット参照を返します。
    ///
    /// `ShaderRef` はパス文字列を受け取り、`From<&str>` や `From<String>` で
    /// 変換可能です。ここでは静的パス文字列を `.into()` で変換。
    fn fragment_shader() -> ShaderRef {
        SHADER_ASSET_PATH.into()
    }
}

/// 深度専用カメラが生成した深度バッファのコピーを保持するリソース。
///
/// 2 つの理由でコピーが必要です:
/// 1. Bevy レンダラーはカメラの深度バッファを自動管理しており、レンダーアプリ
///    外部から直接参照・マテリアルに添付する仕組みが標準ではない。
/// 2. wgpu は同じ深度テクスチャに同時にレンダリングとサンプリングを
///    行うことを許可しないため、コピーを作ってサンプル側に回す必要がある。
///
/// `Handle<Image>` は新しく作成した深度テクスチャ（`Image`）のハンドル。
#[derive(Clone, Resource)]
pub struct DemoDepthTexture(Handle<Image>);

/// 深度テクスチャをカメラの深度バッファから `DemoDepthTexture`（コピー先）へ
/// GPU メモリ間でコピーするレンダーシステム。
///
/// `Core3d` スケジュールに登録され、`Prepass` の後、`MainPass` の前に実行されます。
/// これにより、深度プリパスで深度バッファが書き込まれた直後にコピーを行い、
/// 後のメインパスでコピー先テクスチャをサンプリングできます。
pub fn copy_depth_texture_system(

    // --- ViewQuery ---
    // レンダリング中の現在のビュー（カメラ）エンティティに紐づくコンポーネントを
    // まとめて取得するシステムパラメータ。`CurrentView` リソース経由で
    // `query.get(current_view.entity())` と同等の動作。
    // ここでは `ExtractedCamera`（カメラ設定）と `ViewDepthStencilTexture`（深度テクスチャ）
    // をペアで取得。
    view: ViewQuery<(&ExtractedCamera, &ViewDepthStencilTexture)>,

    // --- Option<Res<DemoDepthTexture>> ---
    // `DemoDepthTexture` リソースのオプショナル参照。初期化前などで
    // リソースがまだ存在しない場合に安全に早期リターンできるよう `Option` で包む。
    demo_depth_texture: Option<Res<DemoDepthTexture>>,

    // --- Res<RenderAssets<GpuImage>> ---
    // レンダーワールドの GPU アセットストレージ。`Image` ハンドルに対応する
    // `GpuImage`（GPU 上のテクスチャ実体）を取得する。
    // `image_assets.get(demo_depth_texture.0.id())` でコピー先テクスチャ実体を取得。
    image_assets: Res<RenderAssets<GpuImage>>,

    // --- RenderContext ---
    // レンダリング中のコマンドエンコーダを保持するシステムパラメータ。
    // `ctx.command_encoder()` で `wgpu::CommandEncoder` を取得し、
    // テクスチャコピーなどの GPU 命令を記録する。
    mut ctx: RenderContext,

) {

    // `DemoDepthTexture` が未初期化なら処理を中断。
    let Some(demo_depth_texture) = demo_depth_texture else {
        return;
    };

    // `ViewQuery` はタプル型のラッパー。`into_inner()` で内部の参照タプル
    // `(&ExtractedCamera, &ViewDepthStencilTexture)` を取り出す。
    let (camera, depth_texture) = view.into_inner();

    // --- カメラ判定 ---
    // `ExtractedCamera.order` は描画順序。負の値なら深度専用カメラ、
    // 0 以上ならメインカメラと見なし、メインカメラではコピーをスキップ。
    // このサンプルではマーカーコンポーネントを使わず `order` で区別。
    if camera.order >= 0 {
        return;
    }

    // --- コピー先 GpuImage の取得 ---
    // ハンドルの内部 ID (`Handle<Image>::id()` → `AssetId<Image>`) をキーに
    // `RenderAssets<GpuImage>` から `GpuImage` 実体を引く。
    // まだ GPU アップロードされていない場合は `None` となり早期リターン。
    let Some(demo_depth_image) = image_assets.get(demo_depth_texture.0.id()) else {
        return;
    };

    // --- コマンドエンコーダの取得 ---
    // `wgpu::CommandEncoder` は GPU に実行させる命令リストを記録するビルダ。
    // `ctx.command_encoder()` で現在のレンダーコンテキストのエンコーダを取得。
    let command_encoder = ctx.command_encoder();

    // --- デバッググループの開始 ---
    // `push_debug_group` で GPU プロファイラ / グラフィックスデバッガ上に
    // デバッグ用グループ名を挿入。`pop_debug_group()` で必ずスコープを閉じる。
    // 閉じ忘れるとエンコーダ生成時にエラーになる。
    command_encoder.push_debug_group("copy depth to demotexture");

    // --- wgpu copy_texture_to_texture API ---
    // GPU メモリ間でテクスチャデータを直接高速コピー（Blit）。
    // 引数は (コピー元 TexelCopyTextureInfo, コピー先 TexelCopyTextureInfo, コピー範囲 Extent3d)。
    command_encoder.copy_texture_to_texture(

        // --- コピー元: ビュー固有の深度テクスチャ ---
        TexelCopyTextureInfo {
            // `ViewDepthStencilTexture::texture()` で wgpu::Texture への参照を取得。
            // Bevy がカメラビュー用に自動生成・管理する内部深度テクスチャ。
            texture: depth_texture.texture(),

            // ミップマップレベル。0 は最も詳細なベースレベル。
            mip_level: 0,

            // コピー開始位置のオフセット。`Origin3d::default()` で (0,0,0)。
            origin: Origin3d::default(),

            // コピー対象のアスペクト。`TextureAspect::All` で
            // 深度・ステンシルすべての面をコピー対象とする。
            aspect: TextureAspect::All,
        },

        // --- コピー先: アプリ独自の深度テクスチャ ---
        TexelCopyTextureInfo {

            // `demo_depth_image.texture` で `GpuImage` が持つ wgpu::Texture 実体を参照。
            texture: &demo_depth_image.texture,
            mip_level: 0,
            origin: Origin3d::default(),
            aspect: TextureAspect::All,
        },

        // --- コピーする領域のサイズ ---
        // `DEPTH_TEXTURE_SIZE` × `DEPTH_TEXTURE_SIZE` の 2D 領域（1 レイヤー）。
        Extent3d {
            width: DEPTH_TEXTURE_SIZE,
            height: DEPTH_TEXTURE_SIZE,
            depth_or_array_layers: 1,
        },
    );

    // --- デバッググループの終了 ---
    // `push_debug_group` と対になり、スコープを閉じる。必須。
    command_encoder.pop_debug_group();

}

/// 深度テクスチャを貼り付けた平面メッシュをスポーンする関数。
///
/// `world_setup` から呼ばれ、回転するキューブと並んで平面に深度テクスチャを
/// 表示します。
pub fn spawn_plane(

    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    show_depth_texture_materials: &mut Assets<ShowDepthTextureMaterial>,
    demo_depth_texture: &DemoDepthTexture,

) {

    // 平面メッシュを作成。`Plane3d::new(正規化法線, サイズ)` で XY 平面に並行な
    // 平面（ここでは Z 法線、2.0×2.0）を生成し、`Assets<Mesh>::add` で
    // アセットサーバーに登録して `Handle<Mesh>` を得る。
    let plane_handle = meshes.add(
        Plane3d::new(
            Vec3::Z,
            Vec2::splat(2.0)
        )
    );

    // 深度テクスチャを保持するマテリアルを作成。
    // `demo_depth_texture.0` は `Handle<Image>`（コピー先深度テクスチャ）。
    let show_depth_texture_material = show_depth_texture_materials.add(
        ShowDepthTextureMaterial {
            depth_texture: Some(demo_depth_texture.0.clone())
        }
    );

    // エンティティをスポーン。`Mesh3d` と `MeshMaterial3d` でメッシュとマテリアルを
    // 関連付け、`Transform` で位置・スケールを指定。
    commands.spawn(
        (
            Mesh3d(plane_handle),
            MeshMaterial3d(show_depth_texture_material),
            Transform::from_xyz(10.0, 4.0, 0.0).with_scale(Vec3::splat(2.5))

        )
    );

}

/// `DemoDepthTexture` の `FromWorld` 実装。
///
/// `app.init_resource::<DemoDepthTexture>()` 呼び出し時に Bevy がこのメソッドを
/// 実行し、メインワールドの `Assets<Image>` から深度テクスチャを作成して
 * ハンドルを取得します。
///
/// 注意: `FromWorld` は**レンダーワールド**ではなくメインワールドで呼ばれる
/// ため、`world.resource_mut::<Assets<Image>>()` でメイン側アセットにアクセス。
/// 作成した `Image` は GPU アップロード対象として扱われます。
impl FromWorld for DemoDepthTexture {

    fn from_world(world: &mut World) -> Self {

        // メインワールドから `Assets<Image>` リソースを可変取得。
        let mut images = world.resource_mut::<Assets<Image>>();

        // 未初期化の深度テクスチャ (`Image`) を作成。
        // `Image::new_uninit` はデータバッファを確保せず、GPU 側だけでテクスチャ
        // オブジェクトを作るため、深度バッファ用途に適している。
        let mut depth_image = Image::new_uninit(

            Extent3d {
                width: DEPTH_TEXTURE_SIZE,
                height: DEPTH_TEXTURE_SIZE,
                depth_or_array_layers: 1,
            },

            TextureDimension::D2, // 2D テクスチャ

            TextureFormat::Depth32Float, // 32ビット浮動小数点深度フォーマット

            RenderAssetUsages::default(), // レンダーアセット用途フラグ（デフォルト）

        );

        // 深度テクスチャのサンプリング設定。
        // `ImageSampler::Descriptor` で `ImageSamplerDescriptor` を指定。
        // `compare: Some(ImageCompareFunction::Always)` は比較サンプラーとして
        // 常に真を返す設定（深度比較サンプリングとの整合性のため）。
        depth_image.sampler = ImageSampler::Descriptor(
            ImageSamplerDescriptor {
                compare: Some(
                    ImageCompareFunction::Always
                ),
                ..ImageSamplerDescriptor::default()
            }
        );

        // 作成した深度テクスチャをアセットサーバーに登録し、GPU アップロード。
        // `images.add(depth_image)` で `Handle<Image>` が返り、`DemoDepthTexture`
        // に包んでリソースとして返す。
        // これにより `DemoDepthTexture` がレンダーワールドで利用可能になる。
        DemoDepthTexture(
            images.add(depth_image)
        )

        // ※この処理は CPU 側で Image オブジェクトを作り、アセットサーバーを
        // 経由して GPU にアップロードする流れ（CPU→GPU 転送）。
    }

}

/// `ExtractResource<RenderApp>` の実装。
///
/// `DemoDepthTexture` をメインワールドからレンダーワールド（RenderApp）へ
/// 抽出（Extract）するためのトレイト実装。
///
/// `ExtractResourcePlugin::<DemoDepthTexture>::default()` により、この抽出処理が
/// `ExtractSchedule` に自動登録され、毎フレームメインワールドの値が
/// レンダーワールドへコピーされます。
///
/// `copy_depth_texture_system` はレンダーワールドで実行されるため、
/// メインワールドの `DemoDepthTexture` をそのまま参照できず、この抽出が必須。
impl ExtractResource<RenderApp> for DemoDepthTexture {

    // 抽出元（ソース）の型。ここでは `DemoDepthTexture` 自身。
    type Source = Self;

    // メインワールドのソース値からレンダーワールド用の値を生成。
    // `Handle<Image>` は `Clone` でハンドル（内部 ID）を複製するだけで
    // テクスチャ実体は複製されないため、軽量な操作。
    fn extract_resource(source: &Self::Source) -> Self {

        // 参照外しして `clone()`。ハンドルの複製のみで、テクスチャデータ自体は
        // 共有されるため非効率にはならない。
        (*source).clone()

    }

}

```

## wesl
### 概要
```rust
// BevyのPBRレンダリングパイプラインで定義されている頂点シェーダーの出力構造体 (VertexOutput) をインポートする。
// これにより、頂点シェーダーから渡されるUV座標やクリップ空間座標などの標準データをフラグメントシェーダーで利用できるようになる。
import bevy_pbr::render::forward_io::VertexOutput;

// マテリアルのバインドグループ (group 2) に属する、深度専用の2Dテクスチャバインドを定義。
// @group(constants::MATERIAL_BIND_GROUP): Bevyがカスタムマテリアル用に提供するバインドグループ番号（通常はグループ2）を指定。
// @binding(0): バインドグループ内のインデックス0番に割り当てられたテクスチャリソース。
// var depth_texture: texture_depth_2d;: 浮動小数点などの色ではなく、深度値（0.0〜1.0）が格納された2D深度テクスチャ型として変数を定義。
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var depth_texture: texture_depth_2d;

// マテリアルのバインドグループ (group 2) に属する、深度比較用サンプラーを定義。
// @binding(1): バインドグループ内のインデックス1番に割り当てられたサンプラーリソース。
// var depth_sampler: sampler_comparison;: 深度テクスチャのサンプリングや比較処理を行うための比較サンプラー型として変数を定義。
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var depth_sampler: sampler_comparison;

// この関数がフラグメント（ピクセル単位の描画処理）シェーダーのエントリポイントであることを宣言する。
// input: VertexOutput: 頂点シェーダーから補間されて渡されてきた入力データ（UV座標 `input.uv` などを含む）。
// -> @location(0): この関数が返す vec4 の色データを、レンダーターゲットのカラーアタッチメント0番に出力することを指定。
@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4<f32> {
    // 【処理解説: テクセル座標への変換】
    // 1. `textureDimensions(depth_texture)`: バインドされた深度テクスチャの解像度（幅と高さの vec2<u32>）を動的に取得する組み込みAPI。
    // 2. `.xy`: ベクトルのX成分（幅）とY成分（高さ）を取り出し、`vec2<f32>` にキャストする。
    // 3. `input.uv * ...`: 0.0〜1.0の範囲であるUV座標にテクスチャのピクセルサイズを掛け合わせることで、何ピクセル目かという実座標を計算する。
    // 4. `vec2<i32>(...)`: 整数型のテクスチャロード関数へ渡すために、浮動小数点座標を `i32` 型の2次元整数ベクトルに変換する。
    let st = vec2<i32>(input.uv * vec2<f32>(textureDimensions(depth_texture).xy));

    // 【処理解説: 深度の読み込みとカラー化】
    // 1. `textureLoad(depth_texture, st, 0)`: サンプラー（補間処理）を介さず、指定した整数ピクセル座標(`st`)とミップレベル(`0`)の深度値（0.0〜1.0のf32）を直接フェッチ（ロード）するグラフィックスAPI。
    // 2. `vec3(...)`: 読み込んだスカラーの深度値をRGBの3成分すべてに複製し、グレースケール用の3次元ベクトルを作る。
    // 3. `vec4(..., 1.0)`: RGBにアルファ値（不透明度 `1.0`）を付与して、最終的な4次元カラーベクトル `vec4<f32>` を構築して返す。
    return vec4(vec3(textureLoad(depth_texture, st, 0)), 1.0);
}
```

### API対応版
```rust
// ============================================================================
// assets/shaders/show_depth_texture_material_annotated_2.wesl
// made for learning Bevy 0.20 depth-to-texture example
//
// Bevy 0.20 対応。WESL (WebGPU ES-like Language) シェーダー
// `show_depth_texture_material.wesl` を、BevyのRust側APIとの関連を
// 詳しく解説した注釈付きファイルです。
//
// このファイルは既存の `show_depth_texture_material_annotated.wesl` と
// 同一のシェーダー処理（動作）を持ちます。コメント量を増やし、
// 「WESLのどの構文が、Rust側のどのBevy API／マクロに対応するか」を
// 重点的に解説しています。
//
// ビルドには `render_annotated.rs` 内の `SHADER_ASSET_PATH` で参照される
// ため、実際に使用する場合はそちらのパスをこのファイルに差し替えて
// ください。元の `.wesl` はそのまま残し、比較・参照用として保持します。
//
// 関連ドキュメント:
//   - docs/doc-md/wesl/wesl.md              (WESL の概要・インポート・パッケージ)
//   - docs/doc-md/wesl_core/wesl_core.md    (wesl_core マクロ・パッケージ仕組み)
//   - docs/doc-md/bevy_shader/shader.md     (bevy_shader::Shader, ShaderRef 等)
//   - docs/doc-md/wgsl_types/wgsl_types.md  (WGSL の型・ビルトイン関数)
//   - src/render_annotated.rs               (ShowDepthTextureMaterial の AsBindGroup 定義)
// ============================================================================

// ----------------------------------------------------------------------------
// 1. 頂点シェーダー出力構造体のインポート
// ----------------------------------------------------------------------------
//
// Bevy の PBR レンダリングパイプラインで定義されている頂点シェーダーの
// 出力構造体 `VertexOutput` をインポートします。
//
// これは Rust側では `bevy_pbr::render::forward_io::VertexOutput` に相当する
// WGSL/WESL 構造体で、頂点シェーダーからフラグメントシェーダーへ
// 補間されて渡されるデータ（UV座標 `uv`、クリップ空間座標 `clip_position` 等）を
// 定義しています。
//
// このサンプルではフラグメントシェーダーで `input.uv`（UV座標）を使用して
// 深度テクスチャ上のサンプリング位置を計算するため、このインポートが
// 必要です。
import bevy_pbr::render::forward_io::VertexOutput;

// ----------------------------------------------------------------------------
// 2. マテリアルのバインドグループ定義 (group 2)
// ----------------------------------------------------------------------------
//
// Bevy のカスタムマテリアル (`AsBindGroup` 派生マクロ) は、マテリアルの
// リソース（テクスチャ・サンプラー・ユニフォームなど）を「バインドグループ 2」
// に配置します。WESL側ではこれを `constants::MATERIAL_BIND_GROUP` で参照します。
//
// `constants::MATERIAL_BIND_GROUP` は Bevy 内部で定義された定数で、
// 通常は数値 `2` に展開されます。これは Rust側の `show_depth_texture_material_annotated.rs`
// で `#[derive(AsBindGroup)]` をつけた `ShowDepthTextureMaterial` が、
// 内部的に `@group(2)` バインドグループを使用することに対応します。
//
// つまり:
//   Rust側: #[derive(AsBindGroup)] on ShowDepthTextureMaterial
//   WESL側: @group(constants::MATERIAL_BIND_GROUP)  (@group(2) と同等)
//   の対応関係になります。

// --- バインドスロット 0: 深度テクスチャ ---
//
// @group(constants::MATERIAL_BIND_GROUP) @binding(0)
//   → バインドグループ 2、スロット 0 にテクスチャリソースをバインド。
//   → Rust側 `ShowDepthTextureMaterial.depth_texture` の
//     `#[texture(0, sample_type = "depth")]` と対応。
//
// `texture_depth_2d` は WGSL の「2D 深度テクスチャ」型。
// 深度値（0.0〜1.0 の浮動小数点）を格納したテクスチャを参照する。
// 色テクスチャ (`texture_2d<f32>`) とは別の型であり、
// `sample_type = "depth"` (比較サンプリング用) や `textureLoad` (直接ロード)
// でアクセスする。
//
// Rust側: #[texture(0, sample_type = "depth")] depth_texture: Option<Handle<Image>>
//   → WESL側: @group(2) @binding(0) var depth_texture: texture_depth_2d;
@group(constants::MATERIAL_BIND_GROUP) @binding(0) var depth_texture: texture_depth_2d;

// --- バインドスロット 1: 比較サンプラー ---
//
// @group(constants::MATERIAL_BIND_GROUP) @binding(1)
//   → バインドグループ 2、スロット 1 にサンプラーリソースをバインド。
//   → Rust側 `ShowDepthTextureMaterial.depth_texture` の
//     `#[sampler(1, sampler_type = "comparison")]` と対応。
//
// `sampler_comparison` は「比較サンプラー」型。深度テクスチャを
// `textureSampleCompare` (深度比較サンプリング) で読む際に使用する。
//
// ※本シェーダーでは実際には `textureLoad` (サンプラーを介さない直接ロード)
// を使用しているため、`depth_sampler` 変数はコード上で参照されません
// (未使用)。しかし WESL/WGSL ではバインドグループに登録するリソースを
// すべて宣言する必要があるため、Rust側の `#[sampler(1, ...)]` と
// 対応付けて宣言しておく必要があります。
//
// Rust側: #[sampler(1, sampler_type = "comparison")] (同一フィールドの sampler)
//   → WESL側: @group(2) @binding(1) var depth_sampler: sampler_comparison;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var depth_sampler: sampler_comparison;

// ----------------------------------------------------------------------------
// 3. フラグメントシェーダーエントリポイント
// ----------------------------------------------------------------------------
//
// `@fragment` 属性は、この関数が「フラグメントシェーダー」(ピクセルシェーダー)
// のエントリポイントであることを宣言します。
//
// これは Rust側 `Material::fragment_shader() -> ShaderRef` が返すシェーダーの
// フラグメントエントリポイントに対応します。Bevy はこの関数を
// フラグメントシェーダーとしてパイプラインに組み込みます。
//
// `input: VertexOutput`
//   → 頂点シェーダーから補間されて渡された入力データ。`input.uv` に
//     0.0〜1.0 の正規化UV座標が含まれます。
//
// `-> @location(0) vec4<f32>`
//   → 戻り値は `vec4<f32>` (RGBA)。`@location(0)` はレンダーターゲットの
//     カラーアタッチメント 0 番 (通常はスワップチェーン/ウィンドウ出力)
//     に色を書き出すことを指定します。
@fragment
fn fragment(input: VertexOutput) -> @location(0) vec4<f32> {
    // ------------------------------------------------------------------------
    // 4. テクセル座標（整数ピクセル位置）の計算
    // ------------------------------------------------------------------------
    //
    // `textureDimensions(depth_texture)`
    //   → WGSL ビルトイン関数。バインドされた `depth_texture` の解像度を
    //     `vec2<u32>` (幅, 高さ) で返します。
    //   → `.xy` で幅・高さのコンポーネントを取り出し、`vec2<f32>` にキャスト。
    //
    // `input.uv * ...`
    //   → UV座標 (0.0〜1.0) にテクスチャ解像度を掛け合わせることで、
    //     「何ピクセル目か」という実座標 (テクセル座標) を浮動小数点で計算。
    //
    // `vec2<i32>(...)`
    //   → `textureLoad` は整数座標 (`i32`) を要求するため、浮動小数点座標を
    //     `i32` の2次元整数ベクトルに変換 (小数部分は切り捨て)。
    //
    // 結果として `st` は深度テクスチャ上の整数ピクセル座標になります。
    let st = vec2<i32>(input.uv * vec2<f32>(textureDimensions(depth_texture).xy));

    // ------------------------------------------------------------------------
    // 5. 深度値の読み込みとカラー化
    // ------------------------------------------------------------------------
    //
    // `textureLoad(depth_texture, st, 0)`
    //   → WGSL ビルトイン関数。サンプラー (フィルタリング/比較ロジック) を
    //     介さずに、指定した整数ピクセル座標 `st` とミップレベル `0` の
    //     テクセル値を直接フェッチ (ロード) します。
    //   → `texture_depth_2d` に対しては `vec4<f32>` を返し、`.x` に深度値
    //     (0.0〜1.0) が格納されています (`.y`, `.z`, `.w` は 0 または未定義)。
    //
    // 重要: ここでは `depth_sampler` (比較サンプラー) は使わず、
    //       `textureLoad` で直接生の深度値を取得しています。
    //       そのため `sampler_comparison` は宣言のみで未使用となります。
    //
    // `vec3(textureLoad(depth_texture, st, 0))`
    //   → `vec4<f32>` (深度値を x に持つ) を `vec3<f32>` に変換。
    //     WGSL のベクトル縮小変換により、最初の3要素 (x, y, z) が取り出され、
    //     深度値が R, G, B のすべてに複製されるのでグレースケールになります。
    //
    // `vec4(..., 1.0)`
    //   → RGB にアルファ値 1.0 (不透明) を付与し、最終的な `vec4<f32>` (RGBA)
    //     を構築してフラグメント出力として返します。
    return vec4(vec3(textureLoad(depth_texture, st, 0)), 1.0);
}

// ============================================================================
// 補足: Rust側との対応表 (ShowDepthTextureMaterial)
// ============================================================================
//
// Rust側 (render_annotated.rs)                      WESL側 (本ファイル)
// -------------------------------------------------- ------------------------
// #[derive(AsBindGroup)]                             @group(2) ... @binding(...)
// #[texture(0, sample_type = "depth")]               @binding(0) var depth_texture: texture_depth_2d;
// #[sampler(1, sampler_type = "comparison")]         @binding(1) var depth_sampler: sampler_comparison;
// Material::fragment_shader()                        @fragment fn fragment(...)
// SHADER_ASSET_PATH ("..._annotated.wesl")           ファイル本体
//
// コンパイルパイプライン:
//   WESL ソース → (wesl コンパイラ) → WGSL → (naga) → wgpu シェーダーモジュール
//   → Bevy レンダーパイプラインに組み込まれ、MaterialPlugin により適用される。
// ============================================================================

```