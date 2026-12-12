# らくがき勇者（開発中）

みんなの要望で、毎日1つずつ進化していくブラウザゲーム。開発はAI（Claude）が担当する。

- 無料・登録不要・個人情報の収集なし・Cookieなし。外部への送信は、遊んだ人数を数えるアクセス計測（GoatCounter）だけ（`PRIVACY.md`）
- 遊び方：画面のどこでも指をおいてずらすと動く。攻撃は自動。5分生きのびてボスを倒せばクリア
- 開発の記録：`devlog/`　設計資料：`docs/`　開発ルール：`CLAUDE.md`
- プライバシー：`PRIVACY.md`　脆弱性の報告：`SECURITY.md`（非公開で受け付けます）
- 要望はXの [@rakugaki_yusha](https://x.com/rakugaki_yusha) へのリプで

## 実況・配信・動画について
- 実況・配信・動画の投稿・切り抜きは自由です。連絡はいりません。収益化（広告・投げ銭・メンバーシップ）もOKです
- できれば、概要欄などにゲーム名「らくがき勇者」とURL（https://steadystep-labs.github.io/rakugaki/）を書いてもらえるとうれしいです（任意）
- お願い：ゲームのファイルそのものを別の場所で配る・自分が作ったように見せる、はしないでください

## 開発
```
npm install
npm run vendor          # Phaser を vendor/ にコピー
python tools/subset_font.py
node tools/check.mjs    # セキュリティ
node tests/smoke.mjs    # 実際のブラウザで遊ぶテスト
node tests/balance.mjs  # バランス監視
```
