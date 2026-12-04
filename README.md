# study-apps

自作のWebアプリ集です。すべて GitHub Pages で公開しています。

**[目次ページを開く](https://huangwox-prog.github.io/study-apps/)**

## にこシステム

バドミントンの練習試合・リーグ戦・トーナメントの対戦表を作るアプリです。

- 練習試合の回転(対戦の組み合わせ)を自動で作成
- 選手はQRコードから自分のスマホで点数を入力・結果を確認
- 複数校の顧問・コーチで共同開催(同じ画面を共有・連絡チャット・お知らせ)
- シングルス・ダブルスの勝率と対戦結果、PDFで保存

[開く](https://huangwox-prog.github.io/study-apps/nico/) ・ ソースは `nico-src/`

## 学習アプリ

| アプリ | 内容 |
|---|---|
| [数学Ⅰ 総合学習](https://huangwox-prog.github.io/study-apps/math-app/) | 数と式・二次関数・三角比。グラフ描画・模試生成・習熟度管理 |
| [基本情報 科目B 模擬試験](https://huangwox-prog.github.io/study-apps/fe-app/) | 本番形式の模擬試験 全13セット |
| [二次関数 実戦攻略](https://huangwox-prog.github.io/study-apps/nijikansu-jissen.html) | 平方完成・最大最小の演習 |
| [数Ⅰ特訓帳](https://huangwox-prog.github.io/study-apps/sugaku1-tokkun.html) | 数と式・集合と命題 31テーマ93問 |
| [有理化道場](https://huangwox-prog.github.io/study-apps/yurika-dojo.html) | ルートの有理化 |
| [一次不等式特訓](https://huangwox-prog.github.io/study-apps/ichiji-futoshiki.html) | 負の数で割るときの不等号 |
| [絶対値特訓](https://huangwox-prog.github.io/study-apps/zettaichi.html) | 絶対値を含む方程式・不等式 |
| [ポモドーロタイマー](https://huangwox-prog.github.io/study-apps/pomodoro/) | 25分作業・休憩、記録つき |

## 技術

- にこシステム: HTML / CSS / JavaScript(ビルドで1ファイルに)、Supabase(ログイン・保存)、Playwright でテスト
- 数学Ⅰ・科目B: React + Vite(`math-app-src/`・`fe-app-src/`)
- そのほか: HTML / CSS / JavaScript

開発には生成AI(Claude)を使っています。
