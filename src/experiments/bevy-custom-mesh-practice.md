# bevy-custom-meshの写経
Bevyの公式例[custom mesh]()<br>
の[写経]()<br>
の学習記録

以下の各項目とモジュール分割は個人的な実装<br>
解説はnemotron 3.5 super VLを使用<br>

## lib
```rust
// lib_annotated.rs
// made by Nemotron 3.5 super VL
//
// Bevy 0.20 対応。クレートのルートモジュール（lib.rs）を注釈付きで解説したファイルです。
//
// このファイルは `src/lib.rs` と同じ階層に配置します。元のファイルを直接編集せず、
// 学習・比較用の参考実装として保持します。
//
// ============================================================================

// `std::ops::Not` トレイトを再エクスポート。
// `processed.contains(&id).not()` のように、bool に対して `.not()` メソッドを
// 呼び出すために使用されます（render.rs の prepare_chunks 内で使用）。
pub use std::ops::Not;

// bevy クレートから、このプロジェクトで使用する主要なアイテムを一括して再エクスポートします。
// `use bevy_compute_mesh_practice::*;` でワールド側・レンダー側のモジュールから
// これらのアイテムにアクセスできるようになります。
pub use bevy::{
    // メッシュの GPU 用途を指定する列挙型。RENDER_WORLD はレンダーワールド専用。
    asset::RenderAssetUsages,

    // テイルウィンドカラーパレット。赤（RED_400）と空色（SKY_400）をメッシュのマテリアル色に使用。
    color::palettes::tailwind::{
        RED_400,
        SKY_400,
    },

    // カメラドライバーシステムが定義されているスケジュール。
    // render.rs で `compute_mesh.before(camera_driver)` と指定する際に使用。
    core_pipeline::schedule::camera_driver,

    // メッシュのプリミティブトポロジ（三角形リストなど）とインデックス形式。
    mesh::Indices,

    // プラットフォーム共通のコレクション型。HashSet は bevy::platform::collections::HashSet として
    // 利用可能（bevy_ecs 内で re-export されている）。
    platform::collections::HashSet,

    // Bevy の主要エントリーポイント（App, Commands, Res, ResMut, Component, Resource, Plugin など）。
    // 世界側の setup 関数やレンダー側の各システムで広く使用される。
    prelude::*,

    render::{
        // コンポーネント抽出に関するトレイトとプラグイン。
        // ExtractComponent: コンポーネントを抽出可能にするトレイト。
        // ExtractComponentPlugin: 抽出を自動化するプラグイン。
        extract_component::{
            ExtractComponent,
            ExtractComponentPlugin,
        },
        // メッシュアロケータ。GPU 側のメッシュバッファスラブを管理。
        mesh::allocator::{
            MeshAllocator,
            MeshAllocatorSettings,
        },
        // レンダーリソースに関する型。バインドグループレイアウト、ストレージバッファ、
        // ユニフォームバッファ、パイプライン記述子など。
        render_resource::{
            binding_types::{
                storage_buffer,
                uniform_buffer,
            },
            *, // BindGroupLayoutDescriptor, BindGroupLayoutEntries, ComputePipelineDescriptor,
               // BindGroupEntries, UniformBuffer, BufferUsages などを一括インポート。
        },
        // レンダーコンテキスト、レンダーグラフ、レンダーキュー。
        // compute_mesh システムで RenderContext, RenderQueue を使用。
        renderer::{
            RenderContext,
            RenderGraph,
            RenderQueue,
        },
        // レンダースケジュールとレンダーアプリ（サブアプリ）。
        Render,
        RenderApp,
        RenderStartup,

    },
};

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `RenderAssetUsages::RENDER_WORLD` (bevy::asset): メッシュアセットがレンダーワールド専用
//   であることを示す。コンピュートシェーダーから直接書き込むメッシュに必須。
// - `MeshAllocator` / `MeshAllocatorSettings` (bevy_render::mesh::allocator):
//   GPU 側のメッシュバッファ（スラブ）を管理。`MeshAllocatorSettings::extra_buffer_usages`
//   に `BufferUsages::STORAGE` を設定することで、コンピュートシェーダーから
//   ストレージバッファとしてアクセス可能になる。
// - `ExtractComponent` / `ExtractComponentPlugin` (bevy_render::extract_component):
//   メインワールドのコンポーネントをレンダーワールドへ抽出。Bevy 0.20 では
//   `#[extract_app(RenderApp)]` で抽出先を指定する。
// - `BindGroupLayoutDescriptor` / `BindGroupLayoutEntries` (bevy_render::render_resource):
//   コンピュートシェーダーのバインドグループレイアウトを記述。
// - `UniformBuffer` / `storage_buffer` / `uniform_buffer`:
//   シェーダーにデータを渡すためのバッファ型とバインディングタイプ。
// - `RenderContext` / `RenderQueue` (bevy_render::renderer):
//   GPU コマンドエンコーダとレンダーキュー。compute_mesh システムで使用。
// - `RenderApp` / `RenderStartup` / `Render` (bevy_render):
//   レンダーワールド（サブアプリ）およびそのスケジュール。コンピュートパイプライン
//   初期化は RenderStartup、毎フレーム処理は Render スケジュールで実行。
//
// ============================================================================

```

## main
```rust
//！この例では、ハンドルを使用して空のメッシュを初期化する方法を示します。
//！レンダーワールドのみの使用法。そのバッファは次に、
//！CPUにデータを転送せずに GPU でシェーダーを計算します
//!
//！ `mesh_allocator` は、関連するスラブへの参照を取得するために使用されます。
//！関心のあるメッシュ データが含まれています。
//! スラブとは、Rustプログラミングにおいて、データを効率的に管理するためのプリアロケートされたストレージ。
//! https://docs.rs/slab/latest/slab/
//!
//！この例では、メッシュ生成の後に `GenerateMesh` コンポーネントは削除されません。

// ============================================================================
// main_annotated.rs
// made by Nemotron 3.5 super VL
//
// Bevy 0.20 対応。compute_mesh 例のエントリーポイントを注釈付きで解説したファイルです。
//
// このファイルは `src/main.rs` と同じ階層に配置します。元のファイルを直接編集せず、
// 学習・比較用の参考実装として保持します。
//
// 実際にビルドに組み込む場合は、`src/main.rs` の中身をこのファイルに差し替えるか、
// あるいは `main.rs` からこのファイルの内容をコピーして使用してください。
//
// ============================================================================

use bevy_compute_mesh_practice::*;

// 各モジュールを宣言し、公開アイテムをインポートします。
mod world;
use world::{
    setup,
};

mod render;
use render::{
    ComputeShaderMeshGeneratorPlugin,
    GenerateMesh,
};

// debug用：Bevy Remote Protocol を使って外部インスペクターからワールドを監視・編集できます。
use bevy::remote::{http::RemoteHttpPlugin, RemotePlugin};

// debug用：機能フラグ "debug" が有効な場合のみログとインスペクターを有効化します。
#[cfg(feature = "debug")]
use bevy::log::{
    LogPlugin,
};
// expected one of "off", "error", "warn", "info", "debug", "trace", or a number 0-5
#[cfg(feature = "debug")]
use bevy_inspector_egui::{bevy_egui::EguiPlugin, quick::WorldInspectorPlugin};

use bevy::camera::ClearColor;

// コンピュートシェーダー用 WESL アセットパス。Bevy 0.20 ではシェーダーは WESL 形式（.wesl）。
const SHADER_ASSET_PATH: &str = "shaders/compute_mesh.wesl";


fn main() {

    let mut app = App::new();

    // debug用：ログフィルタを設定し、wgpu/bevy_render/bevy_ecs のログレベルを "3"（warn）に。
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
    .add_plugins(EguiPlugin::default())
    .add_plugins(WorldInspectorPlugin::default());

    #[cfg(not(feature = "debug"))]
    app
    .add_plugins(DefaultPlugins);


    // 本実装
    app
    .add_plugins(RemotePlugin::default()) // for bevy-inspector
    .add_plugins(RemoteHttpPlugin::default()) //for bevy-inspector
    .add_plugins(
        (
            ComputeShaderMeshGeneratorPlugin,
            // GenerateMesh コンポーネントをメインワールドからレンダーワールドへ抽出するプラグイン。
            // Bevy 0.20 では ExtractComponent はワールドを指定する必要があり、
            // GenerateMesh 構造体に #[extract_app(RenderApp)] アノテーションが付いているため、
            // ここで ExtractComponentPlugin::<GenerateMesh>::default() を登録します。
            ExtractComponentPlugin::<GenerateMesh>::default(),

        )
    )
    .insert_resource(ClearColor(Color::BLACK))
    .add_systems(Startup, setup)
    .run();

}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `App` (bevy::app): Bevy アプリケーションのエントリーポイント。プラグイン登録、
//   リソース挿入、システム登録、実行を行う。
// - `DefaultPlugins` (bevy::prelude): ウィンドウ、レンダー、UI、アセットなど
//   Bevy の標準プラグイン群をまとめて追加する。
// - `ExtractComponentPlugin::<T>::default()` (bevy_render::extract_component):
//   コンポーネント `T` をメインワールドからレンダーワールドへ抽出（抽出スケジュール用に
//   スナップショット化）するプラグイン。Bevy 0.20 では抽出先ワールドを
//   `#[extract_app(RenderApp)]` で指定する必要がある。
// - `ClearColor` (bevy::camera): ビューポートをクリアする際の背景色リソース。
// - `Startup` スケジュール (bevy::app): アプリ起動時に一度だけ実行されるスケジュール。
//   `setup` システムをここに登録し、シーン初期化を行う。
// - `RemotePlugin` / `RemoteHttpPlugin` (bevy_remote): Bevy Remote Protocol により、
//   外部ツール（bevy_inspector_egui など）からワールドをリモート監視・操作できる。
//
// ============================================================================
// 補足: このファイルを実際にビルドに組み込む場合
// ============================================================================
//
// 1. `src/main.rs` の内容をこのファイルの内容で置き換える（またはこのファイルを
//    `main.rs` としてコピーする）。
//
// 2. `src/world.rs`, `src/render.rs`, `src/lib.rs` もそれぞれ `_annotated` 版と
//    比較・差し替えて使用すること。
//
// 3. 元の `src/main.rs` はディスク上に残しておき、参照用として比較に使ってください。
//
// ============================================================================

```

## world
```rust
// world_annotated.rs
// made by Nemotron 3.5 super VL
//
// Bevy 0.20 対応。compute_mesh 例のワールド側（メインワールド）システムを注釈付きで解説したファイルです。
//
// このファイルは `src/world.rs` と同じ階層に配置します。元のファイルを直接編集せず、
// 学習・比較用の参考実装として保持します。
//
// ============================================================================

use bevy_compute_mesh_practice::*;

use crate::render::GenerateMesh;

// ============================================================================
// setup 関数
//
// メインワールドの `Startup` スケジュールで実行され、シーンの初期セットアップを行います。
// 空メッシュを作成し、コンピュートシェーダーで後から埋めるための準備を整え、
// エンティティをスポーンします。
// ============================================================================
pub fn setup(

    mut commands: Commands,
    // メッシュアセットを管理するリソース。空メッシュを追加し、Handle<Mesh> を取得する。
    mut meshes: ResMut<Assets<Mesh>>,
    // マテリアルアセットを管理するリソース。StandardMaterial を追加し、ハンドルを取得する。
    mut materials: ResMut<Assets<StandardMaterial>>,

) {

    // 本当に空のメッシュを Mesh3d で使用するとエラーが発生します
    // そこで、コンピューティング シェーダーが出力したいデータになるようにデータを設定します。
    // Bevy Cuboid メッシュを実装して直接取得した 36 個のインデックスと 24 個の頂点を使用。
    //
    // ここでは各属性に 50 スポットを割り当てます。
    // とても大事なことは、ここで割り当てられたデータ量がコンピュートシェーダーで実装しようとするデータ量よりも大きい（またはちょうど同じ）であることである。
    // データ量によって、mesh_allocatorから取得するバッファーの大きさも定義される。
    // つまり、コンピュートシェーダーで使えるバッファーの大きさになる。
    //
    // コンピュートシェーダーの書き込み中にすべてのスペースが必要ないことが判明した場合、
    // 残りのデータに NaN を書き込むことができます。

    let empty_mesh = {

        // Mesh::new でプリミティブトポロジとレンダーアセット用途を指定。
        // RenderAssetUsages::RENDER_WORLD は、このメッシュがレンダーワールド専用であることを示し、
        // コンピュートシェーダーから GPU 側で直接書き込み可能になります（Bevy 0.20）。
        let mut mesh = Mesh::new(

            PrimitiveTopology::TriangleList,
            RenderAssetUsages::RENDER_WORLD,

        )
        // 頂点位置属性を 50 個（[0.0, 0.0, 0.0] の 50 要素）で初期化。
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, vec![[0.; 3]; 50])
        // 法線属性を 50 個で初期化。
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.; 3]; 50])
        // UV0 属性を 50 個（2D）で初期化。
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, vec![[0.; 2]; 50])
        // インデックスを U32 形式で 50 個（0）で初期化。
        .with_inserted_indices(Indices::U32(vec![0; 50]));

        // メッシュのアセット用途を明示的に RENDER_WORLD に設定（Mesh::new で既に指定済みだが、念のため）。
        mesh.asset_usage = RenderAssetUsages::RENDER_WORLD;

        mesh

    };

    // メッシュをアセットサーバーに登録し、Handle<Mesh> を取得。
    // このハンドルを複数のエンティティで共有でき、1 つのエンティティにだけ
    // GenerateMesh コンポーネントを付けることで「コンピュートシェーダーで埋めるメッシュ」と
    // 「そのまま描画するメッシュ」を区別できます。
    let handle = meshes.add(empty_mesh);

    // メッシュハンドル2つのusersをスポーンさせる
    // 通常通りメッシュハンドルが動くことを示すために`GenerateMesh` を挿入だけする
    commands.spawn(
        (
            // GenerateMesh コンポーネント。このコンポーネントが付いたエンティティのメッシュが、
            // レンダー側の prepare_chunks → compute_mesh フローでコンピュートシェーダーにより埋められます。
            // Bevy 0.20 では #[extract_app(RenderApp)] が付いているため、
            // ExtractComponentPlugin によりレンダーワールドへ自動抽出されます。
            GenerateMesh(handle.clone()),

            // メッシュ描用コンポーネント。Mesh3d はメッシュをエンティティに紐付ける。
            Mesh3d(handle.clone()),

            // マテリアル。赤色（RED_400）の StandardMaterial。
            MeshMaterial3d(materials.add(
                StandardMaterial {
                    base_color: RED_400.into(),
                    ..default()
                }
            )),

            // 位置・回転・スケール。
            Transform::from_xyz(-2.5, 1.5, 0.),

        )
    );

    // 2 つ目のエンティティ：GenerateMesh を付けず、メッシュハンドルのみを使用。
    // コンピュートシェーダーで埋められることなく、通常通り描画されることを示す。
    commands.spawn(
        (
            Mesh3d(handle),

            MeshMaterial3d(materials.add(
                StandardMaterial {
                    base_color: SKY_400.into(),
                    ..default()
                }
            )),

            Transform::from_xyz(2.5, 1.5, 0.),
        )
    );

    // ほかのシーン
    // このメッシュは、シーン内にメッシュが 1 つの場合にのみ機能する Mesh_allocator オフセットを想定しないようにするために、特別にここで実装

    commands.spawn(
        (
            Mesh3d(meshes.add(
                Circle::new(4.0)
            )),

            MeshMaterial3d(materials.add(Color::WHITE)),

            Transform::from_rotation(
                Quat::from_rotation_x(-std::f32::consts::FRAC_PI_2)
            ),
        )
    );

    commands.spawn(
        (
            PointLight {
                shadow_maps_enabled: true,
                ..default()
            },

            Transform::from_xyz(4.0, 8.0, 4.0),
        )
    )

    // カメラ：シーンを撮影するための Camera3d。
    // Bevy のレンダーパイプラインでは、Camera3d を持つエンティティに対して
    // Core3d レンダーグラフが適用され、3D 描画が行われます。
    commands.spawn(
        (
            Camera3d::default(),
            Transform::from_xyz(-2.5, 4.5, 9.0).looking_at(Vec3::ZERO, Vec3::Y),
        )
    );

}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `Commands` (bevy::ecs::system): エンティティのスポーン、コンポーネント挿入、
//   リソース操作などをコマンドとしてバッファリングし、システム終了後に適用する。
// - `ResMut<Assets<Mesh>>` / `ResMut<Assets<StandardMaterial>>` (bevy::asset):
//   アセットストレージへの可変アクセス。`add()` で新しいアセットを登録し Handle を取得。
// - `Mesh::new(PrimitiveTopology, RenderAssetUsages)` (bevy::mesh::Mesh):
//   空メッシュを作成。`RenderAssetUsages::RENDER_WORLD` を指定すると
//   レンダーワールド専用メッシュとなり、コンピュートシェーダーから直接書き込み可能。
// - `with_inserted_attribute` / `with_inserted_indices` (bevy::mesh::Mesh):
//   メッシュに頂点属性（位置、法線、UV）とインデックスを挿入。
// - `GenerateMesh(Handle<Mesh>)` (crate::render::GenerateMesh):
//   この例で定義したコンポーネント。Bevy 0.20 では `#[extract_app(RenderApp)]` により
//   メインワールドからレンダーワールドへ自動抽出される。
// - `Mesh3d` (bevy::prelude): エンティティにメッシュを紐付けるコンポーネント。
// - `MeshMaterial3d` (bevy::prelude): エンティティにマテリアルを紐付けるコンポーネント。
// - `Transform` (bevy::prelude): 位置・回転・スケール。
// - `Camera3d` (bevy::prelude): 3D カメラコンポーネント。Core3d レンダーグラフを暗黙的に適用。
// - `Circle::new` (bevy::math::primitives / bevy_shape): 2D 円のプリミティブ。
//   Bevy 0.20 では `bevy_shape` が `bevy_math` から分離されたが、prelude 経由で
//   変更なく利用可能（bevy 0.20 移行ガイド参照）。
// - `Startup` スケジュール: アプリ起動時に 1 回だけ実行される。シーン初期化に最適。
//
// ============================================================================

```

## render
```rust
// render_annotated.rs
// made by Nemotron 3.5 super VL
//
// Bevy 0.20 対応。compute_mesh 例のレンダーワールド側システムを注釈付きで解説したファイルです。
//
// このファイルは `src/render.rs` と同じ階層に配置します。元のファイルを直接編集せず、
// 学習・比較用の参考実装として保持します。
//
// ============================================================================

use bevy_compute_mesh_practice::*;

use crate::SHADER_ASSET_PATH;


// ============================================================================
// ComputeShaderMeshGeneratorPlugin
//
// この例に必要なすべてのシステムとレンダーノードを整理するためのプラグイン。
// レンダーワールド（RenderApp）に対して、コンピュートパイプラインの初期化、
// 処理対象メッシュの準備、コンピュートパスの実行を登録します。
// ============================================================================
pub struct ComputeShaderMeshGeneratorPlugin;

impl Plugin for ComputeShaderMeshGeneratorPlugin {

    fn build(&self, app: &mut App) {

        // レンダーワールド（RenderApp）のサブアプリを取得。
        // 取得できない場合（レンダープラグインが未追加など）は早期リターン。
        let Some(render_app) = app.get_sub_app_mut(RenderApp) else {
            return;
        };

        render_app
        // ChunksToProcess リソースをレンダーワールドに初期化。
        // このフレームでコンピュートシェーダー処理が必要なメッシュの AssetId リストを保持。
        .init_resource::<ChunksToProcess>()
        // RenderStartup スケジュールに init_compute_pipeline を登録。
        // アプリ起動時に 1 回だけ実行され、コンピュートパイプラインとバインドグループレイアウトを準備。
        .add_systems(RenderStartup, init_compute_pipeline)
        // Render スケジュールに prepare_chunks を登録。
        // 毎フレーム実行され、GenerateMesh コンポーネントを持つメッシュのうち
        // 未処理のものを ChunksToProcess に蓄積する。
        .add_systems(Render, prepare_chunks)
        // RenderGraph スケジュールに compute_mesh を登録。
        // camera_driver より前に実行され、コンピュートシェーダーでメッシュバッファを埋める。
        // Bevy 0.20 では RenderGraph スケジュール内のセット順序が .chain_weak() に変更されたが、
        // この単一システム登録には直接的な影響はない。
        .add_systems(RenderGraph, compute_mesh.before(camera_driver));        

    }


    fn finish(&self, app: &mut App) {

        let Some(render_app) = app.get_sub_app_mut(RenderApp) else {
            return;
        };

        render_app
        .world_mut()
        .resource_mut::<MeshAllocatorSettings>()


        // これにより、mesh allocator meshをコンピュートシェーダー内のストレージバッファーとして使用できる。
        // つまり、このメッシュスラブからコンピュートシェーダーを書くことができる。
        // BufferUsages::STORAGE を設定することで、ストレージバッファとして GPU から読み書き可能になる。
        .extra_buffer_usages = BufferUsages::STORAGE;

    }

}

// コンピュートシェーダーで満たされる空メッシュをハンドルする
// #[derive(Component, ExtractComponent, Clone)] により：
// - Component: ECS コンポーネントとして登録
// - ExtractComponent: メインワールドからレンダーワールドへ抽出可能にする
// - Clone: ハンドルのクローンを許可
// #[extract_app(RenderApp)] は Bevy 0.20 で導入され、抽出先ワールドを明示的に指定する。
// これにより ExtractComponentPlugin::<GenerateMesh>::default() が正しく動作する。
#[derive(Component, ExtractComponent, Clone)]
#[extract_app(RenderApp)]
pub struct GenerateMesh(pub Handle<Mesh>);

// フィールドを pub にすることで、world.rs など他のモジュールから
// `GenerateMesh(handle.clone())` というコンストラクタ呼び出しが可能になる。
// タプル構造体のフィールドはデフォルトで非公開（private）なので、pub が必須。

// レンダーワールド
// 地形やボクセルなどでチャンク生成するのが本来の使用法
// ChunksToProcess はレンダーワールド専用リソース。
#[derive(Resource, Default)]
struct ChunksToProcess(Vec<AssetId<Mesh>>);

// ============================================================================
// prepare_chunks システム
//
// Render スケジュールで毎フレーム実行。
// GenerateMesh コンポーネントを持つエンティティを走査し、未処理のメッシュの
// AssetId を ChunksToProcess に蓄積する。これにより、各メッシュに対して
// コンピュートシェーダーによるメッシュ生成を 1 回だけ実行する。
// ============================================================================
pub fn prepare_chunks(

    // GenerateMesh コンポーネントを持つエンティティに対するクエリ（不変参照）。
    meshes_to_generate: Query<&GenerateMesh>,

    // 今回のフレームで処理すべきメッシュ ID リストを保持するミュータブルリソース。
    mut chunks: ResMut<ChunksToProcess>,

    // パイプラインキャッシュ。コンピュートパイプラインの準備完了を確認。
    pipeline_cache: Res<PipelineCache>,

    // コンピュートパイプラインリソース（init_compute_pipeline で挿入済み）。
    pipeline: Res<ComputePipeline>,

    // 処理済み AssetId を保持するローカル状態。
    // Local<T> はシステム呼び出し間で値を保持し、毎フレーム自動リセットされない。
    // ここでは HashSet を使い、2 回以上処理しないようにする。
    mut processed: Local<HashSet<AssetId<Mesh>>>,


) {
    // コンピュートパイプラインが準備完了していない場合、メッシュを処理しない。
    // パイプラインが準備できていない段階で AssetId をキャッシュすると、
    // 後でパイプラインが準備できたときに処理漏れが発生するため。
    if pipeline_cache.get_compute_pipeline(pipeline.pipeline).is_some() {

        // Handle<Mesh> から AssetId を取得。
        // 後に mesh_allocator から関連バッファーを取得するのに使う。
        let chunk_data: Vec<AssetId<Mesh>> 
            = meshes_to_generate.iter().filter_map(
                |gmesh| {
                    let id = gmesh.0.id();
                    // processed に含まれていない ID のみを抽出（未処理のみ）。
                    processed.contains(&id).not().then_some(id)
                }
            )
            .collect();

        // メッシュをキャッシュ：処理済みとして記録し、重複処理を防ぐ。
        for id in &chunk_data {
            processed.insert(*id);
        }

        chunks.0 = chunk_data;

    }

}


// コンピュートパイプラインのレイアウトとパイプライン ID を保持するリソース。
#[derive(Resource)]
struct ComputePipeline {
    layout: BindGroupLayoutDescriptor,
    pipeline: CachedComputePipelineId,
}

// コンピュートパイプラインを初期化するシステム。
// RenderStartup スケジュールで 1 回だけ実行される。
fn init_compute_pipeline(
    
    mut commands: Commands,
    asset_server: Res<AssetServer>,
    pipeline_cache: Res<PipelineCache>,
    
) {
    // バインドグループレイアウト記述子を作成。
    // コンピュートシェーダーに渡すデータのバインディング順序と種類を定義。
    let layout = BindGroupLayoutDescriptor::new(

        "",

        &BindGroupLayoutEntries::sequential(

            ShaderStages::COMPUTE,

            (
                // ユニフォームバッファ：オフセットデータ（頂点・インデックス範囲）
                uniform_buffer::<DataRanges>(false),
                // ストレージバッファ：頂点データ（コンピュートシェーダーから書き込み可能）
                storage_buffer::<Vec<f32>>(false),
                // ストレージバッファ：インデックスデータ（コンピュートシェーダーから書き込み可能）
                storage_buffer::<Vec<u32>>(false),

            )
        )
    );

    // アセットサーバーから WESL シェーダーを読み込み。
    // Bevy 0.20 ではシェーダーは WESL 形式（.wesl）で記述。
    let shader = asset_server.load(SHADER_ASSET_PATH);

    // コンピュートパイプラインをキューに登録（非同期に準備される）。
    let pipeline = pipeline_cache.queue_compute_pipeline(        
        ComputePipelineDescriptor {

            label: Some("Mesh generation compute shader".into()),

            layout: vec![layout.clone()],

            shader: shader.clone(),

            ..default()

        }
    );

    // パイプライン情報をリソースとして挿入。prepare_chunks と compute_mesh で使用。
    commands.insert_resource(
        ComputePipeline {
            layout,
            pipeline,
        }
    );

}

// 頂点/インデックス Mesh_allocator バッファ スラブの頂点とインデックスのオフセットを保持するユニフォーム。
// #[derive(ShaderType)] により、シェーダー側とレイアウトが一致するよう
// 同期された Rust 構造体となる。
#[derive(ShaderType)]
struct DataRanges {

    vertex_start: u32,
    vertex_end: u32,
    index_start: u32,
    index_end: u32,

}

// ============================================================================
// compute_mesh システム
//
// RenderGraph スケジュールで実行（camera_driver より前）。
// ChunksToProcess に蓄積された各メッシュ ID に対して、コンピュートシェーダーを
// ディスパッチし、メッシュバッファを GPU 側で埋める。
// ============================================================================
fn compute_mesh(

    // レンダーコンテキスト。コマンドエンコーダやレンダーデバイスを取得するために使用。
    mut render_context: RenderContext,
    // 今回処理すべきメッシュ ID リスト。
    chunks: Res<ChunksToProcess>,
    // メッシュアロケータ。GPU 側のメッシュバッファスラブを管理。
    mesh_allocator: Res<MeshAllocator>,
    // パイプラインキャッシュ。コンピュートパイプラインとバインドグループレイアウトを取得。
    pipeline_cache: Res<PipelineCache>,
    // コンピュートパイプラインリソース。
    pipeline: Res<ComputePipeline>,
    // レンダーキュー。バッファ書き込み時に使用。
    render_queue: Res<RenderQueue>

) {
    // パイプラインが準備完了していなければ早期リターン。
    let Some(init_pipeline) = pipeline_cache.get_compute_pipeline(
        pipeline.pipeline
    ) else {
        return;
    };

    // ChunksToProcess に蓄積された各メッシュ ID に対してコンピュートシェーダーを実行。
    for mesh_id in &chunks.0 {
        
        info!(?mesh_id, "processing mesh");

        // Mesh_allocator はメッシュのスラブを保持するため、ここで取得するバッファーには、
        // 要求しているメッシュ以外のデータも含めることができる。そのため、範囲フィールドが存在する。
        // これらのバッファ内の範囲外のデータには「触れないでください」。

        // 指定メッシュの頂点バッファスライスを取得。
        let vertex_buffer_slice = mesh_allocator.mesh_vertex_slice(mesh_id).unwrap();

        // 指定メッシュのインデックスバッファスライスを取得。
        let index_buffer_slice = mesh_allocator.mesh_index_slice(mesh_id).unwrap();

        // 頂点・インデックスの範囲を DataRanges ユニフォームとして構築。
        let first = DataRanges {

            // 頂点ごとに 8 つの頂点データ値 (pos, normal, uv) があり、
            // vertex_buffer_slice.range.start はそのすべてのデータを含む「頂点要素」内にあるため、
            // 各インデックスはシェーダー コードにとって 8 つのインデックスの価値があります。
            // ただし、各頂点インデックスは単一の値であるため、頂点インデックスのインデックスは
            // その値とまったく同じになります。
            vertex_start: vertex_buffer_slice.range.start * 8,
            vertex_end: vertex_buffer_slice.range.end * 8,
            index_start: index_buffer_slice.range.start,
            index_end: index_buffer_slice.range.end,

        };

        // ユニフォームバッファを構築し、GPU に書き込む。
        let mut uniforms = UniformBuffer::from(first);

        uniforms.write_buffer(
            render_context.render_device(),
            &render_queue,
        );
        
        // 完全な Mesh_allocator スラブと、頂点バッファとインデックス バッファの最初の
        // インデックスオフセットをバインドグループとして渡す。
        let bind_group = render_context.render_device().create_bind_group(

            None,
            &pipeline_cache.get_bind_group_layout(&pipeline.layout),
            &BindGroupEntries::sequential(
                (
                    &uniforms,
                    vertex_buffer_slice.buffer.as_entire_buffer_binding(),
                    index_buffer_slice.buffer.as_entire_buffer_binding(),
                )
            )
        );

        // コンピュートパスを開始。
        let mut pass = render_context
                        .command_encoder()
                        .begin_compute_pass(
                            &ComputePassDescriptor{

                                label: Some("Mesh generation compute pass"),

                                ..default()

                            }
                        );

        pass.push_debug_group("compute_mesh");

        pass.set_bind_group(0, &bind_group, &[]);

        pass.set_pipeline(init_pipeline);

        // ここでは 1,1,1 ワークグループのみをディスパッチしますが、実際のコンピューティング
        // シェーダーはより多くのより大きなサイズのワークグループを活用します。
        pass.dispatch_workgroups(1, 1, 1);

        pass.pop_debug_group();   

    }

}

// ============================================================================
// 補足: Bevy 0.20 における主なAPIと役割
// ============================================================================
//
// - `Plugin` / `App::get_sub_app_mut(RenderApp)` (bevy::app / bevy_render):
//   プラグインタイレード。`get_sub_app_mut(RenderApp)` でレンダーワールド（サブアプリ）
//   にアクセスし、レンダー専用のリソースやシステムを登録する。
// - `RenderStartup` / `Render` / `RenderGraph` スケジュール (bevy_render):
//   レンダーワールドで実行されるスケジュール。RenderStartup は初期化（1 回）、
//   Render は毎フレーム、RenderGraph はレンダーグラフ実行前にシステムを配置。
// - `ExtractComponent` / `#[extract_app(RenderApp)]` (bevy_render::extract_component):
//   Bevy 0.20 で導入。コンポーネントをメインワールドからレンダーワールドへ抽出。
//   抽出先ワールドを `#[extract_app(RenderApp)]` で明示指定する必要がある。
// - `MeshAllocator` / `MeshAllocatorSettings` (bevy_render::mesh::allocator):
//   GPU 側メッシュバッファを管理。`extra_buffer_usages = BufferUsages::STORAGE` により
//   コンピュートシェーダーからストレージバッファとしてアクセス可能。
// - `BindGroupLayoutDescriptor` / `BindGroupLayoutEntries` (bevy_render::render_resource):
//   コンピュートシェーダーのバインドグループレイアウトを記述。
//   `uniform_buffer::<T>(readonly)` / `storage_buffer::<T>(readonly)` でバインディング種類を指定。
// - `ComputePipelineDescriptor` / `PipelineCache` / `CachedComputePipelineId`:
//   コンピュートパイプラインを記述・管理。`queue_compute_pipeline` で非同期に準備。
// - `UniformBuffer` (bevy_render::render_resource):
//   シェーダーに渡すユニフォームデータを GPU に書き込むバッファ。
// - `RenderContext` / `RenderQueue` (bevy_render::renderer):
//   コマンドエンコーダを取得し、GPU にコマンドを送信。
// - `ComputePassDescriptor` / `dispatch_workgroups`:
//   コンピュートパスを開始し、シェーダーをディスパッチ。
// - `ShaderType` (bevy_render::render_resource):
//   シェーダー側構造体とレイアウトを一致させるための派生マクロ。
//
// ============================================================================

```

## wesl
```rust
// ============================================================================
// assets/shaders/compute_mesh_annotated.wesl
// made for learning Bevy 0.20 compute_mesh example
//
// Bevy 0.20 対応。WESL (WebGPU ES-like Language) コンピュートシェーダー
// `compute_mesh.wesl` を、BevyのRust側APIとの関連を詳しく解説した
// 注釈付きファイルです。
//
// このファイルは既存の `compute_mesh.wesl` と同一のシェーダー処理（動作）を持ちます。
// コメント量を増やし、「WESLのどの構文が、Rust側のどのBevy API／マクロに対応するか」を
// 重点的に解説しています。
//
// ビルドには `src/render_annotated.rs` 内の `SHADER_ASSET_PATH` で参照される
// ため、実際に使用する場合はそちらのパスをこのファイルに差し替えて
// ください。元の `.wesl` はそのまま残し、比較・参照用として保持します。
//
// 関連ドキュメント:
//   - docs/doc-md/wesl/wesl.md              (WESL の概要・インポート・パッケージ)
//   - docs/doc-md/bevy_shader/shader.md     (bevy_shader::Shader, ShaderRef 等)
//   - src/render_annotated.rs               (DataRings, ComputePipeline, bind_group 定義)
// ============================================================================

// ----------------------------------------------------------------------------
// 1. コンピュートシェーダー用のユニフォーム構造体 (DataRanges)
// ----------------------------------------------------------------------------
//
// Rust側 `src/render_annotated.rs` で定義されている `DataRanges` 構造体と
// 対応します。`#[derive(ShaderType)]` をつけることで、WESL側の構造体と
// メモリレイアウトが一致するよう同期されます。
//
// Rust側:
//   #[derive(ShaderType)]
//   struct DataRanges {
//       vertex_start: u32,
//       vertex_end: u32,
//       index_start: u32,
//       index_end: u32,
//   }
//
// WESL側ではこの構造体をバインドグループのユニフォームバッファとして
// 宣言し、コンピュートシェーダーから頂点・インデックスのオフセット
// 範囲を参照します。
struct DataRanges {
    // vertex_data ストレージバッファ内の、このメッシュの頂点データの
    // 開始オフセット（u32）。mesh_allocator から取得した
    // vertex_buffer_slice.range.start * 8 に対応。
    vertex_start: u32,
    // vertex_data ストレージバッファ内の、このメッシュの頂点データの
    // 終了オフセット（u32）。
    vertex_end: u32,
    // index_data ストレージバッファ内の、このメッシュのインデックスデータの
    // 開始オフセット（u32）。
    index_start: u32,
    // index_data ストレージバッファ内の、このメッシュのインデックスデータの
    // 終了オフセット（u32）。
    index_end: u32,
}

// ----------------------------------------------------------------------------
// 2. バインドグループ 0 の宣言 (group 0)
// ----------------------------------------------------------------------------
//
// Bevy 側 `src/render_annotated.rs` の `init_compute_pipeline` で
// `BindGroupLayoutEntries::sequential` により、コンピュートシェーダー用の
// バインドグループレイアウトが定義されています。WESL側ではこれを
// `@group(0) @binding(N)` で宣言します。
//
// 対応関係:
//   Rust側: uniform_buffer::<DataRanges>(false)
//     → WESL側: @group(0) @binding(0) var<uniform> data_range: DataRanges;
//
//   Rust側: storage_buffer::<Vec<f32>>(false)
//     → WESL側: @group(0) @binding(1) var<storage, read_write> vertex_data: array<f32>;
//
//   Rust側: storage_buffer::<Vec<u32>>(false)
//     → WESL側: @group(0) @binding(2) var<storage, read_write> index_data: array<u32>;
//
// ※ Rust側の `false` は「読み取り専用ではない（可変）」を意味し、
//   WESL側の `<storage, read_write>`（読み書き可能ストレージバッファ）に対応。

// --- バインドスロット 0: ユニフォームバッファ (オフセット情報) ---
//
// @group(0) @binding(0) var<uniform> data_range: DataRanges;
//   → バインドグループ 0、スロット 0 にユニフォームバッファをバインド。
//   → `var<uniform>` はシェーダーから読み取り専用のユニフォームバッファ。
//   → Rust側 `UniformBuffer::from(first)` で書き込まれた `DataRanges` 値が
//     このバッファに格納され、シェーダーから `data_range.vertex_start` 等で
//     参照可能。
@group(0) @binding(0) var<uniform> data_range: DataRanges;

// --- バインドスロット 1: ストレージバッファ (頂点データ, 読み書き) ---
//
// @group(0) @binding(1) var<storage, read_write> vertex_data: array<f32>;
//   → バインドグループ 0、スロット 1 に頂点データ用のストレージバッファをバインド。
//   → `var<storage, read_write>` は GPU から読み書き可能なストレージバッファ。
//   → `array<f32>` は頂点属性 (pos.x, pos.y, pos.z, normal.x, normal.y, normal.z,
//     uv.x, uv.y) を連続して格納した f32 配列。
//   → Rust側 `storage_buffer::<Vec<f32>>(false)` と対応。
//   → mesh_allocator から取得した頂点バッファスライスの実体がここにバインドされる。
@group(0) @binding(1) var<storage, read_write> vertex_data: array<f32>;

// --- バインドスロット 2: ストレージバッファ (インデックスデータ, 読み書き) ---
//
// @group(0) @binding(2) var<storage, read_write> index_data: array<u32>;
//   → バインドグループ 0、スロット 2 にインデックスデータ用のストレージバッファをバインド。
//   → `array<u32>` は三角形のインデックスを u32 で格納した配列。
//   → Rust側 `storage_buffer::<Vec<u32>>(false)` と対応。
//   → mesh_allocator から取得したインデックスバッファスライスの実体がここにバインドされる。
@group(0) @binding(2) var<storage, read_write> index_data: array<u32>;

// ----------------------------------------------------------------------------
// 3. コンピュートシェーダーエントリポイント (main)
// ----------------------------------------------------------------------------
//
// `@compute` 属性は、この関数が「コンピュートシェーダー」のエントリポイント
// であることを宣言します。これは Rust側の `ComputePipelineDescriptor` で
// キューされたコンピュートパイプラインのシェーダーとして組み込まれます。
//
// `@workgroup_size(1)`
//   → ワークグループサイズを (1, 1, 1) に指定。これは Rust側の
//     `pass.dispatch_workgroups(1, 1, 1)` と対応します。
//   → 実際のコンピュートシェーダーでは、より多くのスレッドを並列処理するため
//     ワークグループサイズを大きくするのが一般的です。
//
// `main(@builtin(global_invocation_id) global_id: vec3<u32>)`
//   → コンピュートシェーダーのメイン関数。`global_invocation_id` ビルトイン変数により、
//     現在実行中のインボケーションのグローバルIDを取得できます。
//   → 本サンプルではハードコードされたキューブデータを書き込むため、
//     `global_id` は実際には使用されません。
//
// パイプラインの流れ:
//   Rust側 `init_compute_pipeline` → `pipeline_cache.queue_compute_pipeline(...)`
//     → WESLシェーダー読み込み → コンピュートパイプライン準備
//   Rust側 `compute_mesh` → `pass.set_pipeline(init_pipeline)`
//     → `pass.dispatch_workgroups(1, 1, 1)` → この `@compute` 関数が実行される
@compute @workgroup_size(1)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
    // ------------------------------------------------------------------------
    // 4. 頂点データの書き込みループ
    // ------------------------------------------------------------------------
    //
    // このループでは、ハードコードされた `vertices` 配列のデータを
    // `vertex_data` ストレージバッファに書き込みます。
    //
    // `for (var i = 0u; i < 192; i++)`
    //   → `vertices` 配列の要素数は 24 頂点 × 8 成分 (xyz + normal.xyz + uv.xy) =
    //     192 個の f32 値。192 回繰り返してすべて書き込む。
    //   → WGSL では `arrayLength` が const 配列に対して機能しないため、
    //     固定値 192 を使用しているとのコメントが元ファイルにある。
    //
    // `vertex_data[i + data_range.vertex_start] = vertices[i];`
    //   → `data_range.vertex_start` は mesh_allocator から取得したこのメッシュの
    //     頂点バッファ開始オフセット（Rust側 `vertex_buffer_slice.range.start * 8`）。
    //   → このオフセットから順に書き込むことで、メッシュアロケータのスラブ内の
    //     他メッシュのデータを上書きしないようにする。
    //   → 書き込み範囲を超えると別メッシュのデータを破壊するため注意が必要。
    for (var i = 0u; i < 192; i++) {
        vertex_data[i + data_range.vertex_start] = vertices[i];
    }

    // ------------------------------------------------------------------------
    // 5. インデックスデータの書き込みループ
    // ------------------------------------------------------------------------
    //
    // ハードコードされた `indices` 配列のデータを `index_data` ストレージ
    // バッファに書き込みます。
    //
    // `for (var i = 0u; i < 36; i++)`
    //   → `indices` 配列の要素数は 36 (6 面 × 2 三角形 × 3 インデックス)。
    //
    // `index_data[i + data_range.index_start] = u32(indices[i]);`
    //   → `data_range.index_start` は mesh_allocator から取得したこのメッシュの
    //     インデックスバッファ開始オフセット（Rust側
    //     `index_buffer_slice.range.start`）。
    //   → `u32(indices[i])` はインデックス値を u32 型として明示的にキャスト。
    for (var i = 0u; i < 36; i++) {
        index_data[i + data_range.index_start] = u32(indices[i]);
    }
}

// ----------------------------------------------------------------------------
// 6. ハードコードされたキューブメッシュデータ
// ----------------------------------------------------------------------------
//
// このシェーダーでは、コンピュートシェーダーが生成するメッシュデータを
// コード内に直接ハードコードしています。実際のユースケース（地形生成、
// ボクセルチャンクなど）では、ここでプロシージャルに頂点・インデックスを
// 計算して書き込みます。
//
// `half_size` / `min` / `max`
//   → キューブの半分サイズ (1.5) と、最小・最大コーナー座標。
//     `min = -1.5, max = 1.5` で辺長 3.0 のキューブ。
//
// `vertices` 配列
//   → 各頂点について「xyz(3) + normal.xyz(3) + uv.xy(2) = 8 f32 値」の並び。
//     24 頂点 × 8 = 192 f32 値。
//     面ごとに法線方向を固定し、UV座標も設定。
//
// `indices` 配列
//   → 各面を 2 つの三角形 (6 インデックス) で構成。6 面 × 6 = 36 インデックス。
//     インデックスは `vertices` 配列の中の頂点インデックス（0〜23）を参照。

// half the size of the cube
const half_size = vec3(1.5);
const min = -half_size;
const max = half_size;

// Suppose Y-up right hand, and camera look from +Z to -Z
const vertices = array(
    // xyz, normal.xyz, uv.xy
    // Front
    min.x, min.y, max.z, 0.0, 0.0, 1.0, 0.0, 0.0,
    max.x, min.y, max.z, 0.0, 0.0, 1.0, 1.0, 0.0,
    max.x, max.y, max.z, 0.0, 0.0, 1.0, 1.0, 1.0,
    min.x, max.y, max.z, 0.0, 0.0, 1.0, 0.0, 1.0,
    // Back
    min.x, max.y, min.z, 0.0, 0.0, -1.0, 1.0, 0.0,
    max.x, max.y, min.z, 0.0, 0.0, -1.0, 0.0, 0.0,
    max.x, min.y, min.z, 0.0, 0.0, -1.0, 0.0, 1.0,
    min.x, min.y, min.z, 0.0, 0.0, -1.0, 1.0, 1.0,
    // Right
    max.x, min.y, min.z, 1.0, 0.0, 0.0, 0.0, 0.0,
    max.x, max.y, min.z, 1.0, 0.0, 0.0, 1.0, 0.0,
    max.x, max.y, max.z, 1.0, 0.0, 0.0, 1.0, 1.0,
    max.x, min.y, max.z, 1.0, 0.0, 0.0, 0.0, 1.0,
    // Left
    min.x, min.y, max.z, -1.0, 0.0, 0.0, 1.0, 0.0,
    min.x, max.y, max.z, -1.0, 0.0, 0.0, 0.0, 0.0,
    min.x, max.y, min.z, -1.0, 0.0, 0.0, 0.0, 1.0,
    min.x, min.y, min.z, -1.0, 0.0, 0.0, 1.0, 1.0,
    // Top
    max.x, max.y, min.z, 0.0, 1.0, 0.0, 1.0, 0.0,
    min.x, max.y, min.z, 0.0, 1.0, 0.0, 0.0, 0.0,
    min.x, max.y, max.z, 0.0, 1.0, 0.0, 0.0, 1.0,
    max.x, max.y, max.z, 0.0, 1.0, 0.0, 1.0, 1.0,
    // Bottom
    max.x, min.y, max.z, 0.0, -1.0, 0.0, 0.0, 0.0,
    min.x, min.y, max.z, 0.0, -1.0, 0.0, 1.0, 0.0,
    min.x, min.y, min.z, 0.0, -1.0, 0.0, 1.0, 1.0,
    max.x, min.y, min.z, 0.0, -1.0, 0.0, 0.0, 1.0
);

const indices = array(
    0, 1, 2, 2, 3, 0, // front
    4, 5, 6, 6, 7, 4, // back
    8, 9, 10, 10, 11, 8, // right
    12, 13, 14, 14, 15, 12, // left
    16, 17, 18, 18, 19, 16, // top
    20, 21, 22, 22, 23, 20, // bottom
);

// ============================================================================
// 補足: Rust側との対応表 (compute_mesh.wesl)
// ============================================================================
//
// Rust側 (src/render_annotated.rs)                      WESL側 (本ファイル)
// -------------------------------------------------- ------------------------
// #[derive(ShaderType)] struct DataRanges {...}         struct DataRanges {...}
// uniform_buffer::<DataRanges>(false)                   @group(0) @binding(0) var<uniform> data_range: DataRanges;
// storage_buffer::<Vec<f32>>(false)                     @group(0) @binding(1) var<storage, read_write> vertex_data: array<f32>;
// storage_buffer::<Vec<u32>>(false)                     @group(0) @binding(2) var<storage, read_write> index_data: array<u32>;
// ComputePipelineDescriptor                            @compute @workgroup_size(1) fn main(...)
// pass.dispatch_workgroups(1, 1, 1)                     @workgroup_size(1)
// UniformBuffer::from(first) / write_buffer             data_range (uniform バッファに書き込まれる)
// mesh_allocator.mesh_vertex_slice / mesh_index_slice   vertex_data / index_data (ストレージバッファとしてバインド)
// SHADER_ASSET_PATH ("shaders/compute_mesh.wesl")       ファイル本体
//
// コンパイルパイプライン:
//   WESL ソース → (wesl コンパイラ) → WGSL → (naga) → wgpu シェーダーモジュール
//   → Bevy の ComputePipeline に組み込まれ、compute_mesh システムで
//     pass.set_pipeline + pass.dispatch_workgroups により実行される。
// ============================================================================

```
