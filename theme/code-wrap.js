
(function(){
  // ページ内のすべての pre を取得
  const pres = document.querySelectorAll('pre');

  // pre がない場合なにもせず終了
  if(pres.length == 0) return;

  pres.forEach(pre => {
    // pre 内の code を取得
    const code = pre.querySelector('code');

    // 折り返しボタンを作成
    const wrapBtn = document.createElement('button');
    wrapBtn.className = 'wrap-button';
    wrapBtn.textContent = '折り返し';
    wrapBtn.title = wrapBtn.ariaLabel = 'コードを折り返す';

    // ボタンのクリックイベントを設定
    wrapBtn.addEventListener('click', wrap_code, false);

    // ボタンを pre の先頭に追加
    pre.prepend(wrapBtn);
  })
})();

function wrap_code(){
  // クリックされたボタンの親要素 pre を取得
  const pre = this.closest('pre');

  // .wrap のオン・オフを切り替え
  pre.classList.toggle('wrap');
}