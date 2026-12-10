# Changelog

## [1.22.0](https://github.com/nejcm/market-bot/compare/v1.21.0...v1.22.0) (2026-12-10)

### Features

- default anthropic to 5.5 models with refusal handling ([41522d2](https://github.com/nejcm/market-bot/commit/41522d2b919503ea70d1ebe1fc2eb2ddde22144b))

## [1.21.0](https://github.com/nejcm/market-bot/compare/v1.20.3...v1.21.0) (2026-12-09)

### Features

- export ticker facts and universe leads for investing-bot (#297) ([64605fb](https://github.com/nejcm/market-bot/commit/64605fba2c0777a8152de2015295bed6450f4ad3))

## [1.20.3](https://github.com/nejcm/market-bot/compare/v1.20.2...v1.20.3) (2026-12-09)

### Bug Fixes

- bump dompurify to 3.5.0 for high-severity sanitizer bypass (#298) ([b937aeb](https://github.com/nejcm/market-bot/commit/b937aeba8904d936c82c7d8f59b6dde383640310))

## [1.20.2](https://github.com/nejcm/market-bot/compare/v1.20.1...v1.20.2) (2026-11-23)

### Bug Fixes

- **sec-debt:** withhold a lease-inclusive total its own legs dispute (#295) ([190a0b1](https://github.com/nejcm/market-bot/commit/190a0b1bd858261546c6fb2be22ac1e2c02b3d15))

## [1.20.1](https://github.com/nejcm/market-bot/compare/v1.20.0...v1.20.1) (2026-11-22)

### Bug Fixes

- **sec-debt:** withhold debt totals that leave out commercial paper (#294) ([020c194](https://github.com/nejcm/market-bot/commit/020c194e1c74ebf153e787f0cb931a2f3af02345))

## [1.20.0](https://github.com/nejcm/market-bot/compare/v1.19.67...v1.20.0) (2026-11-22)

### Features

- **corpus:** count instants where annual and interim debt disagree (#293) ([96d88c7](https://github.com/nejcm/market-bot/commit/96d88c7e21295e3ed4ece80813f01b720224b5f5))

## [1.19.67](https://github.com/nejcm/market-bot/compare/v1.19.66...v1.19.67) (2026-11-22)

### Bug Fixes

- **sec-debt:** veto unplaced current finance leases at every instant (#292) ([3452bca](https://github.com/nejcm/market-bot/commit/3452bca143d5e61d631d72fbc0c4703e1fd301d7))

## [1.19.66](https://github.com/nejcm/market-bot/compare/v1.19.65...v1.19.66) (2026-11-21)

### Bug Fixes

- surface special dividends and judge payout over 3 fiscal years (#291) ([886dcaf](https://github.com/nejcm/market-bot/commit/886dcaf14a91d1c393895792fc223546546fcef4))

## [1.19.65](https://github.com/nejcm/market-bot/compare/v1.19.64...v1.19.65) (2026-11-21)

### Bug Fixes

- **valuation-workbench:** use only same-period debt in ev rows (#290) ([c4a72bf](https://github.com/nejcm/market-bot/commit/c4a72bfb6db8c53e53015e922f3edcff6c89fea3))

## [1.19.64](https://github.com/nejcm/market-bot/compare/v1.19.63...v1.19.64) (2026-11-21)

### Bug Fixes

- **sec-debt:** recover older debt from comparative faces, dated by their proof (#289) ([f0f71cc](https://github.com/nejcm/market-bot/commit/f0f71ccb3c83bc5216370d58e8b01c61d40774f8))

## [1.19.63](https://github.com/nejcm/market-bot/compare/v1.19.62...v1.19.63) (2026-11-21)

### Bug Fixes

- **ev-bridge:** read every current investment concept so sti is not understated (#288) ([f8f144d](https://github.com/nejcm/market-bot/commit/f8f144d9d3ff4ea695c05f9e01bfa9862d1d31ee))

## [1.19.62](https://github.com/nejcm/market-bot/compare/v1.19.61...v1.19.62) (2026-11-21)

### Bug Fixes

- **ev-bridge:** withhold bridge lines filed only in another currency (#287) ([678b06e](https://github.com/nejcm/market-bot/commit/678b06e058f32d7c3d0aed404b433399f5ba0677))

## [1.19.61](https://github.com/nejcm/market-bot/compare/v1.19.60...v1.19.61) (2026-11-20)

### Bug Fixes

- **financial-lens:** add liquidity, burn and runway to strength (#286) ([18df97b](https://github.com/nejcm/market-bot/commit/18df97b54200b1c925a404659adb94cda3fd308f))

## [1.19.60](https://github.com/nejcm/market-bot/compare/v1.19.59...v1.19.60) (2026-11-20)

### Bug Fixes

- **debt:** sum short-term bank loans beside current maturities (#285) ([ad56d83](https://github.com/nejcm/market-bot/commit/ad56d838083a31d5b2d3265ca9a5a654c525a009))

## [1.19.59](https://github.com/nejcm/market-bot/compare/v1.19.58...v1.19.59) (2026-11-20)

### Bug Fixes

- **value-lens:** withhold price/book on negative book, unassessed peers (#284) ([c7e1456](https://github.com/nejcm/market-bot/commit/c7e14568b2017f6905a189b65a465224e733b131))

## [1.19.58](https://github.com/nejcm/market-bot/compare/v1.19.57...v1.19.58) (2026-11-20)

### Bug Fixes

- **postures:** require every applicable criterion before support (#283) ([152f0f4](https://github.com/nejcm/market-bot/commit/152f0f479894cafef8044452aff8e956076b5720))

## [1.19.57](https://github.com/nejcm/market-bot/compare/v1.19.56...v1.19.57) (2026-11-20)

### Bug Fixes

- **financial-lens:** price latest close from its chart, not usd default (#282) ([b0bb6bf](https://github.com/nejcm/market-bot/commit/b0bb6bf3afb14b3fcfdf366747a892869b9bab52))

## [1.19.56](https://github.com/nejcm/market-bot/compare/v1.19.55...v1.19.56) (2026-11-20)

### Bug Fixes

- **workbench:** claim restated values only where a metric used them (#281) ([1c6ffe9](https://github.com/nejcm/market-bot/commit/1c6ffe94c8e603df5d92b8f808241544cf59fa3d))

## [1.19.55](https://github.com/nejcm/market-bot/compare/v1.19.54...v1.19.55) (2026-11-19)

### Bug Fixes

- **capital-return:** scope earliest dividend year to the xbrl record (#280) ([8241083](https://github.com/nejcm/market-bot/commit/824108323f5a8afe9538da32568a4c8b0f8e25a6))

## [1.19.54](https://github.com/nejcm/market-bot/compare/v1.19.53...v1.19.54) (2026-11-19)

### Bug Fixes

- **capital-return:** date earliest dividend year from filed common paid (#279) ([876a155](https://github.com/nejcm/market-bot/commit/876a155f09bb7c04f797aa04c914696da9c42c62))

## [1.19.53](https://github.com/nejcm/market-bot/compare/v1.19.52...v1.19.53) (2026-11-19)

### Bug Fixes

- **statements:** drop 12-month spans off their filing's fiscal year (#278) ([c1bff7f](https://github.com/nejcm/market-bot/commit/c1bff7f7440eb32627ba38cf3bdd60a1c65eb0fa))

## [1.19.52](https://github.com/nejcm/market-bot/compare/v1.19.51...v1.19.52) (2026-11-19)

### Bug Fixes

- **console:** read published ev/revenue status instead of re-deriving (#277) ([e18a5ea](https://github.com/nejcm/market-bot/commit/e18a5eaafa29d47629e8c11682bccdc76774c773))

## [1.19.51](https://github.com/nejcm/market-bot/compare/v1.19.50...v1.19.51) (2026-11-19)

### Bug Fixes

- **statements:** drop flow facts without a start at normalization (#276) ([50e7d30](https://github.com/nejcm/market-bot/commit/50e7d306a576752bb3b2e71423b61a249e95acee))

## [1.19.50](https://github.com/nejcm/market-bot/compare/v1.19.49...v1.19.50) (2026-11-19)

### Bug Fixes

- **statements:** share one year-alignment rule keyed by series kind (#275) ([e8edf39](https://github.com/nejcm/market-bot/commit/e8edf3914db308db273645202bb92246961ddc32))

## [1.19.49](https://github.com/nejcm/market-bot/compare/v1.19.48...v1.19.49) (2026-11-19)

### Bug Fixes

- **capital-return:** date earliest dividend year from dividends paid (#274) ([13b76a0](https://github.com/nejcm/market-bot/commit/13b76a0498fc1609575c1248b98bd69120c6339a))

## [1.19.48](https://github.com/nejcm/market-bot/compare/v1.19.47...v1.19.48) (2026-11-19)

### Bug Fixes

- **financial-lens:** withhold market-cap ratios on undeclared currency (#273) ([a453594](https://github.com/nejcm/market-bot/commit/a453594ea80909360c8d692a17a5b840be98f6c9))

## [1.19.47](https://github.com/nejcm/market-bot/compare/v1.19.46...v1.19.47) (2026-11-19)

### Bug Fixes

- **replay:** capture and replay alpha-search runs (#272) ([dee1af5](https://github.com/nejcm/market-bot/commit/dee1af5a471e31309b8521ff1924c906911deabc))

## [1.19.46](https://github.com/nejcm/market-bot/compare/v1.19.45...v1.19.46) (2026-11-18)

### Bug Fixes

- **business-framework:** triage brief-depth not-assessed rows diagnostic (#271) ([14d6050](https://github.com/nejcm/market-bot/commit/14d60500203db98123a864f3a4f72429b5b66898))

## [1.19.45](https://github.com/nejcm/market-bot/compare/v1.19.44...v1.19.45) (2026-11-18)

### Bug Fixes

- **sec:** name component capex tags in the not-filed reason (#270) ([fc33d61](https://github.com/nejcm/market-bot/commit/fc33d61c6fb69db97b62d70d6ac0b845e48a2623))

## [1.19.44](https://github.com/nejcm/market-bot/compare/v1.19.43...v1.19.44) (2026-11-18)

### Bug Fixes

- **workbench:** price sub-0.1% restatements at the first filing (#269) ([32ec290](https://github.com/nejcm/market-bot/commit/32ec290ef79353c373f930cf7fa404b29cd70a52))

## [1.19.43](https://github.com/nejcm/market-bot/compare/v1.19.42...v1.19.43) (2026-11-18)

### Bug Fixes

- **sec:** label early-january 52/53-week years by the prior year (#268) ([7613b4d](https://github.com/nejcm/market-bot/commit/7613b4dc407a89a83941090923c5822c29aefa1b))

## [1.19.42](https://github.com/nejcm/market-bot/compare/v1.19.41...v1.19.42) (2026-11-18)

### Bug Fixes

- **capital-return:** bound a capped earliest dividend year (#267) ([d127bab](https://github.com/nejcm/market-bot/commit/d127babdde0c6731cf455ffaefe9ecf5f7610e82))

## [1.19.41](https://github.com/nejcm/market-bot/compare/v1.19.40...v1.19.41) (2026-11-18)

### Bug Fixes

- **sec:** declare a debt leg untagged at the pair's instant (#266) ([384180d](https://github.com/nejcm/market-bot/commit/384180d5beb9f167a0f3d6691f03a1f5e865753f))

## [1.19.40](https://github.com/nejcm/market-bot/compare/v1.19.39...v1.19.40) (2026-11-18)

### Bug Fixes

- **sec:** derive gross profit for issuers tagging only quarter tables (#265) ([31d6945](https://github.com/nejcm/market-bot/commit/31d6945a03b6dd377a733ffe20da8add4c4f5e7d))

## [1.19.39](https://github.com/nejcm/market-bot/compare/v1.19.38...v1.19.39) (2026-11-18)

### Bug Fixes

- **dividends:** fill dividends per share years the primary tag skips (#264) ([559d03f](https://github.com/nejcm/market-bot/commit/559d03f72dca15f12b03d798103270dc5a567a94))

## [1.19.38](https://github.com/nejcm/market-bot/compare/v1.19.37...v1.19.38) (2026-11-18)

### Bug Fixes

- **sec:** take the debt maturity ladder from one annual filing instant (#263) ([de9fdf2](https://github.com/nejcm/market-bot/commit/de9fdf24f495dabd1af151bf646000614f77b26e))

## [1.19.37](https://github.com/nejcm/market-bot/compare/v1.19.36...v1.19.37) (2026-11-18)

### Bug Fixes

- **sec:** ignore stale real estate tags when the sic is unknown (#262) ([8ce2ea4](https://github.com/nejcm/market-bot/commit/8ce2ea43b21a3921e5af7d2afc01d9a7b728d8e4))

## [1.19.36](https://github.com/nejcm/market-bot/compare/v1.19.35...v1.19.36) (2026-11-18)

### Bug Fixes

- **sec:** declare capex the sec summary withholds without a sic (#261) ([5d04615](https://github.com/nejcm/market-bot/commit/5d04615ef0e098bf910189babb6c4ab595ea6e2f))

## [1.19.35](https://github.com/nejcm/market-bot/compare/v1.19.34...v1.19.35) (2026-11-18)

### Bug Fixes

- **sec:** drop forward and unproven companyfacts rows in raw-row readers (#259) ([68c7049](https://github.com/nejcm/market-bot/commit/68c7049ba43e547d92a373fdae5040afe0fe9154))

## [1.19.34](https://github.com/nejcm/market-bot/compare/v1.19.33...v1.19.34) (2026-11-15)

### Bug Fixes

- **figures:** check typed figures in fred-only market-update claims (#258) ([bca8ebc](https://github.com/nejcm/market-bot/commit/bca8ebca43839950fdd1d09068e56f52a33d2a21))

## [1.19.33](https://github.com/nejcm/market-bot/compare/v1.19.32...v1.19.33) (2026-11-15)

### Bug Fixes

- **audit:** drop a pruned metric reference's sources from spotlights (#257) ([c298468](https://github.com/nejcm/market-bot/commit/c2984688544446f6fe3354ae058c05085fce33e1))

## [1.19.32](https://github.com/nejcm/market-bot/compare/v1.19.31...v1.19.32) (2026-11-15)

### Bug Fixes

- **lens:** fail closed on reit capex scope without sic or statements (#256) ([ce44447](https://github.com/nejcm/market-bot/commit/ce444475ac4e4b991183bde7c40ee19f6d5065da))

## [1.19.31](https://github.com/nejcm/market-bot/compare/v1.19.30...v1.19.31) (2026-11-15)

### Bug Fixes

- **figures:** reference market snapshot values instead of typing them (#255) ([e8f715d](https://github.com/nejcm/market-bot/commit/e8f715d090d7e933223fd42c56c9b7b64ef4e51b))

## [1.19.30](https://github.com/nejcm/market-bot/compare/v1.19.29...v1.19.30) (2026-11-15)

### Bug Fixes

- **profile:** drop drafted profiles and gap skipped web evidence (#254) ([43441d6](https://github.com/nejcm/market-bot/commit/43441d61a113a2ef33bab7d26f10cd2710f10316))

## [1.19.29](https://github.com/nejcm/market-bot/compare/v1.19.28...v1.19.29) (2026-11-15)

### Bug Fixes

- **statements:** drop companyfacts facts whose period ends after filing (#253) ([ac61a9f](https://github.com/nejcm/market-bot/commit/ac61a9fc9f4c2e37cf796089ebe841c4f39d4d5b))

## [1.19.28](https://github.com/nejcm/market-bot/compare/v1.19.27...v1.19.28) (2026-11-15)

### Bug Fixes

- **figures:** read a code/code pair as the figure's unit and check hours (#252) ([58f31ce](https://github.com/nejcm/market-bot/commit/58f31cefed0b9205b3ffdff1ab161fcd5e549883))

## [1.19.27](https://github.com/nejcm/market-bot/compare/v1.19.26...v1.19.27) (2026-11-15)

### Bug Fixes

- **lens:** keep reit capex summary and rows in step with the lens (#251) ([fd84414](https://github.com/nejcm/market-bot/commit/fd844148ade9dabfc683a60bd3b4b5ccfa863c8e))

## [1.19.26](https://github.com/nejcm/market-bot/compare/v1.19.25...v1.19.26) (2026-11-15)

### Bug Fixes

- **figures:** check news claims that co-cite a deterministic source (#250) ([401dfd6](https://github.com/nejcm/market-bot/commit/401dfd6a909a993682b8b9941c626be99b70e9aa))

## [1.19.25](https://github.com/nejcm/market-bot/compare/v1.19.24...v1.19.25) (2026-11-15)

### Bug Fixes

- **completeness:** name filed 10-qs that companyfacts does not carry (#249) ([fe58a99](https://github.com/nejcm/market-bot/commit/fe58a99178eba2369900df361ea545aaf1f1fd2f))

## [1.19.24](https://github.com/nejcm/market-bot/compare/v1.19.23...v1.19.24) (2026-11-15)

### Bug Fixes

- **figures:** check both figures of a slash pair, withhold unreadable (#248) ([c562180](https://github.com/nejcm/market-bot/commit/c56218061647e85cf892d9b4a313da3017b65910))

## [1.19.23](https://github.com/nejcm/market-bot/compare/v1.19.22...v1.19.23) (2026-11-15)

### Bug Fixes

- **figures:** read hyphenated power units and describe figure pruning (#247) ([75e9358](https://github.com/nejcm/market-bot/commit/75e93582c567307d33dd66eeb594011ed58b6fde))

## [1.19.22](https://github.com/nejcm/market-bot/compare/v1.19.21...v1.19.22) (2026-11-15)

### Bug Fixes

- **statements:** gate reit fcf when real estate investment is tagged (#246) ([16c7495](https://github.com/nejcm/market-bot/commit/16c74953d9b9c2982854e23752b5741742b2fc35))

## [1.19.21](https://github.com/nejcm/market-bot/compare/v1.19.20...v1.19.21) (2026-11-15)

### Bug Fixes

- **audit:** verify figures in claims citing only news sources (#245) ([2e7ca5f](https://github.com/nejcm/market-bot/commit/2e7ca5f4e8a203764f4b757495483f7c1f17bce7))

## [1.19.20](https://github.com/nejcm/market-bot/compare/v1.19.19...v1.19.20) (2026-11-15)

### Bug Fixes

- **lens:** align summary pcf guards with the statements path (#243) ([33d0702](https://github.com/nejcm/market-bot/commit/33d0702c0edfd273b3ff3352c15d4c755303a541))

## [1.19.19](https://github.com/nejcm/market-bot/compare/v1.19.18...v1.19.19) (2026-11-15)

### Bug Fixes

- **audit:** prune uncited figures from the spotlight selection rationale (#244) ([25cc7ed](https://github.com/nejcm/market-bot/commit/25cc7ed693cf034ac465f2f69d8835389ecdde4e))

## [1.19.18](https://github.com/nejcm/market-bot/compare/v1.19.17...v1.19.18) (2026-11-15)

### Bug Fixes

- **lens:** declare reit capex not applicable instead of not filed (#242) ([a9fb9e4](https://github.com/nejcm/market-bot/commit/a9fb9e4a84b3bf9a86e9e515d7de2d8528c08f78))

## [1.19.17](https://github.com/nejcm/market-bot/compare/v1.19.16...v1.19.17) (2026-11-15)

### Bug Fixes

- **debt:** accept extension face rows proven to sum debt and leases (#240) ([4a81cdc](https://github.com/nejcm/market-bot/commit/4a81cdc41783b6807d7da560904e422a428dc54b))
- **lens:** read reconciled ttm for interim roe, roa and pcf (#241) ([464b0f2](https://github.com/nejcm/market-bot/commit/464b0f27df72d5db65ddc2345b184fd14adb4e7c))

## [1.19.16](https://github.com/nejcm/market-bot/compare/v1.19.15...v1.19.16) (2026-11-14)

### Bug Fixes

- **statements:** reject restatements a filing cannot prove (#239) ([f87b3fc](https://github.com/nejcm/market-bot/commit/f87b3fc7cebbb45b5fdcdffc344fcebd3bd4af18))

## [1.19.15](https://github.com/nejcm/market-bot/compare/v1.19.14...v1.19.15) (2026-11-14)

### Bug Fixes

- **dividends:** accept 52/53-week quarter spans for dividends per share (#238) ([5b51454](https://github.com/nejcm/market-bot/commit/5b51454a4c17abd470c3c0e4a515d0feb57880e5))

## [1.19.14](https://github.com/nejcm/market-bot/compare/v1.19.13...v1.19.14) (2026-11-14)

### Bug Fixes

- **financial-lens:** annualize interim flows by days, not rounded months (#237) ([273afa5](https://github.com/nejcm/market-bot/commit/273afa58ff494515549858cfa14ca91894311e84))

## [1.19.13](https://github.com/nejcm/market-bot/compare/v1.19.12...v1.19.13) (2026-11-14)

### Bug Fixes

- **dividends:** interim rows follow the concept of the newest year (#236) ([ac63980](https://github.com/nejcm/market-bot/commit/ac6398077458e9722535152b695338b6bffcdac5))

## [1.19.12](https://github.com/nejcm/market-bot/compare/v1.19.11...v1.19.12) (2026-11-14)

### Bug Fixes

- **dividends:** reconcile dividends per share with dividends paid (#235) ([b18c041](https://github.com/nejcm/market-bot/commit/b18c0416c2c149f720c5d6877ee7de51ea3d7ec1))

## [1.19.11](https://github.com/nejcm/market-bot/compare/v1.19.10...v1.19.11) (2026-11-14)

### Bug Fixes

- **statements:** drop sub-quarter spans from every duration series (#234) ([f372660](https://github.com/nejcm/market-bot/commit/f372660936b0950733794c9b2ee8b5522ee31542))

## [1.19.10](https://github.com/nejcm/market-bot/compare/v1.19.9...v1.19.10) (2026-11-14)

### Bug Fixes

- **statements:** ignore forward-period facts as ttm superseding proof (#233) ([d460dc8](https://github.com/nejcm/market-bot/commit/d460dc8355871098a01aa54081bcb5f91abc188a))

## [1.19.9](https://github.com/nejcm/market-bot/compare/v1.19.8...v1.19.9) (2026-11-14)

### Bug Fixes

- **metric-engine:** list each unresolved label once with its periods (#232) ([4b1598e](https://github.com/nejcm/market-bot/commit/4b1598e2b858bc8fd2dc8f5dc02876d9a5aa2cb8))

## [1.19.8](https://github.com/nejcm/market-bot/compare/v1.19.7...v1.19.8) (2026-11-14)

### Bug Fixes

- **codex:** skip the expected code mode notice in item counts (#231) ([718c85c](https://github.com/nejcm/market-bot/commit/718c85c2f2900b869c856b79d391656c1cc49102))

## [1.19.7](https://github.com/nejcm/market-bot/compare/v1.19.6...v1.19.7) (2026-11-12)

### Bug Fixes

- **workbench:** date annual rows only by reporting-currency filings (#230) ([24da6b3](https://github.com/nejcm/market-bot/commit/24da6b35643d9d903c9717b52e7751baaed17eb9))

## [1.19.6](https://github.com/nejcm/market-bot/compare/v1.19.5...v1.19.6) (2026-11-12)

### Bug Fixes

- **comps:** name sec ingestion lag in peer debt exclusions (#229) ([7b905cf](https://github.com/nejcm/market-bot/commit/7b905cf42b8ddb8d78d34d73942201336807e487))

## [1.19.5](https://github.com/nejcm/market-bot/compare/v1.19.4...v1.19.5) (2026-11-12)

### Bug Fixes

- **events:** accept issuer domains named by a leading-words prefix (#228) ([73fb3e2](https://github.com/nejcm/market-bot/commit/73fb3e207701ac01abc0bea627690c95c165bfdb))

## [1.19.4](https://github.com/nejcm/market-bot/compare/v1.19.3...v1.19.4) (2026-11-12)

### Bug Fixes

- **completeness:** state what the untagged-interim gap means (#227) ([bf131a7](https://github.com/nejcm/market-bot/commit/bf131a719ac778e01e62d602b1698c0a56ccddd8))

## [1.19.3](https://github.com/nejcm/market-bot/compare/v1.19.2...v1.19.3) (2026-11-12)

### Bug Fixes

- **segments:** say segment gaps cover us-gaap facts only (#226) ([4706157](https://github.com/nejcm/market-bot/commit/4706157260e062b77338690d12d15a28cc7b7e57))

## [1.19.2](https://github.com/nejcm/market-bot/compare/v1.19.1...v1.19.2) (2026-11-12)

### Bug Fixes

- **segments:** ignore geography totals outside the region unit (#225) ([2c6c1cf](https://github.com/nejcm/market-bot/commit/2c6c1cfe6dd33820a1bb87838d7226b1c21d411e))

## [1.19.1](https://github.com/nejcm/market-bot/compare/v1.19.0...v1.19.1) (2026-11-12)

### Bug Fixes

- **scoring:** record close fetch failures instead of waiting (#224) ([03de115](https://github.com/nejcm/market-bot/commit/03de115ebc097fb673024f68d82c58ad3dd2e36c))

## [1.19.0](https://github.com/nejcm/market-bot/compare/v1.18.2...v1.19.0) (2026-11-12)

### Features

- **model:** record codex item counts per exec call (#223) ([ac7ceab](https://github.com/nejcm/market-bot/commit/ac7ceab8f82677e7ec7d8fa9cff516a415bfd5c4))

## [1.18.2](https://github.com/nejcm/market-bot/compare/v1.18.1...v1.18.2) (2026-11-12)

### Bug Fixes

- **model:** disable codex built-in tools on pipeline exec calls (#222) ([4b55791](https://github.com/nejcm/market-bot/commit/4b55791d07369da890c69586d70e18461ff72e37))

## [1.18.1](https://github.com/nejcm/market-bot/compare/v1.18.0...v1.18.1) (2026-11-12)

### Bug Fixes

- **metrics:** require one prior period end for the near-zero floor (#221) ([eb1e992](https://github.com/nejcm/market-bot/commit/eb1e99201eaa5e5fb5e5446de9b9471fee0e7eea))

## [1.18.0](https://github.com/nejcm/market-bot/compare/v1.17.0...v1.18.0) (2026-11-12)

### Features

- **statements:** extend revenue across a proven concept switch (#220) ([a15f0c4](https://github.com/nejcm/market-bot/commit/a15f0c45ddc9f4e5c0895a62918639f378dd8ecd))

## [1.17.0](https://github.com/nejcm/market-bot/compare/v1.16.13...v1.17.0) (2026-11-11)

### Features

- **framework:** caveat revenue growth that spans an acquisition (#219) ([0e55a2b](https://github.com/nejcm/market-bot/commit/0e55a2b20d8d0d417d98b7d9364bbf5ff76386f8))

## [1.16.13](https://github.com/nejcm/market-bot/compare/v1.16.12...v1.16.13) (2026-11-11)

### Bug Fixes

- **history:** ignore sub-0.1% re-roundings in earlier-basis marks (#218) ([122502a](https://github.com/nejcm/market-bot/commit/122502a3af29991190768df8be74a9f0d83a2551))

## [1.16.12](https://github.com/nejcm/market-bot/compare/v1.16.11...v1.16.12) (2026-11-11)

### Bug Fixes

- **valuation:** withhold revenue-multiple verdict on stale revenue (#217) ([d6a884d](https://github.com/nejcm/market-bot/commit/d6a884dfa2fc2e85e3fc097af03870b6866bbbdb))

## [1.16.11](https://github.com/nejcm/market-bot/compare/v1.16.10...v1.16.11) (2026-11-11)

### Bug Fixes

- **metrics:** withhold yoy and cash conversion on near-zero bases (#216) ([be3efaf](https://github.com/nejcm/market-bot/commit/be3efaff90ac8be26b2fd01a1ba0c0b93500e749))

## [1.16.10](https://github.com/nejcm/market-bot/compare/v1.16.9...v1.16.10) (2026-11-11)

### Bug Fixes

- **lens:** label yahoo dividend yield as forward indicated (#215) ([f38fb95](https://github.com/nejcm/market-bot/commit/f38fb95d0102402d8950546e64cd9741aa4a4fca))

## [1.16.9](https://github.com/nejcm/market-bot/compare/v1.16.8...v1.16.9) (2026-11-11)

### Bug Fixes

- **lens:** withhold yahoo payout across currencies (#214) ([68b1a50](https://github.com/nejcm/market-bot/commit/68b1a50acbfc88d05105e6af60c795e75fad18fd))

## [1.16.8](https://github.com/nejcm/market-bot/compare/v1.16.7...v1.16.8) (2026-11-11)

### Bug Fixes

- **invariants:** catch valuation evidence beside non-usd statements (#213) ([a0d711e](https://github.com/nejcm/market-bot/commit/a0d711e001135ce1259ce2b69f4dd36a2fd8fac4))

## [1.16.7](https://github.com/nejcm/market-bot/compare/v1.16.6...v1.16.7) (2026-11-11)

### Bug Fixes

- **comps:** carry peer quote currency and gate non-usd peers (#212) ([06243f9](https://github.com/nejcm/market-bot/commit/06243f943dec2c440cbdd64e71eac5b18eca344c))

## [1.16.6](https://github.com/nejcm/market-bot/compare/v1.16.5...v1.16.6) (2026-11-11)

### Bug Fixes

- **console:** withhold stale cash and debt in the equity ledger (#211) ([9ca9956](https://github.com/nejcm/market-bot/commit/9ca9956dc35e79fbde689d58ad6f5a23c503f459))

## [1.16.5](https://github.com/nejcm/market-bot/compare/v1.16.4...v1.16.5) (2026-11-11)

### Bug Fixes

- **sec:** declare newer interim periods under another revenue tag (#210) ([e4df42f](https://github.com/nejcm/market-bot/commit/e4df42fffcfca37d7b9e3c7cd1c9f2867c69a722))

## [1.16.4](https://github.com/nejcm/market-bot/compare/v1.16.3...v1.16.4) (2026-11-11)

### Bug Fixes

- **framework:** read phase inputs at the revenue period (#209) ([cb1cf3d](https://github.com/nejcm/market-bot/commit/cb1cf3db933ddd7499cf4fca23493e8f5b3b6808))

## [1.16.3](https://github.com/nejcm/market-bot/compare/v1.16.2...v1.16.3) (2026-11-11)

### Bug Fixes

- **web-figures:** verify power and energy figures (#208) ([d712ff7](https://github.com/nejcm/market-bot/commit/d712ff7744722a2c59c9179db807fbf923be1411))

## [1.16.2](https://github.com/nejcm/market-bot/compare/v1.16.1...v1.16.2) (2026-11-11)

### Bug Fixes

- **workbench:** cite the sources behind not-meaningful cells (#207) ([738d378](https://github.com/nejcm/market-bot/commit/738d378e85a3d7d50e65c68b27e77d0fa1b42ecd))

## [1.16.1](https://github.com/nejcm/market-bot/compare/v1.16.0...v1.16.1) (2026-11-11)

### Bug Fixes

- **trends:** flag points filed before a later restatement (#206) ([5a42df5](https://github.com/nejcm/market-bot/commit/5a42df53ba5b69021af319e2c6ac84740d101858))

## [1.16.0](https://github.com/nejcm/market-bot/compare/v1.15.8...v1.16.0) (2026-11-11)

### Features

- catch defect classes across every saved run and in check (#205) ([6aad90d](https://github.com/nejcm/market-bot/commit/6aad90d84d7c6f7694a5e067dc4d18f44654ca50))

## [1.15.8](https://github.com/nejcm/market-bot/compare/v1.15.7...v1.15.8) (2026-11-11)

### Bug Fixes

- stop publishing translated, stale and sign-flipped values (#203) ([1756392](https://github.com/nejcm/market-bot/commit/1756392a69fcd743b5b78f82ce092f0e31764114))

## [1.15.7](https://github.com/nejcm/market-bot/compare/v1.15.6...v1.15.7) (2026-11-10)

### Bug Fixes

- bound scoring waits and stop electing translation currencies (#202) ([54edce9](https://github.com/nejcm/market-bot/commit/54edce9fe1c8b8dc995c337c48b42278de60d360))

## [1.15.6](https://github.com/nejcm/market-bot/compare/v1.15.5...v1.15.6) (2026-11-10)

### Bug Fixes

- **scoring:** stop holiday-short bursa windows from burning attempts (#200) ([50cff83](https://github.com/nejcm/market-bot/commit/50cff8345b615bf7378967e8bb24a20df618ab59))

## [1.15.5](https://github.com/nejcm/market-bot/compare/v1.15.4...v1.15.5) (2026-11-10)

### Bug Fixes

- **valuation:** price trailing market cap on filed diluted share counts (#199) ([d79f4da](https://github.com/nejcm/market-bot/commit/d79f4da749c6f214cc1473c775623ed6d1ee9c3c))

## [1.15.4](https://github.com/nejcm/market-bot/compare/v1.15.3...v1.15.4) (2026-11-10)

### Bug Fixes

- **scoring:** lock start-up calibration and type score rows by status (#198) ([1a79496](https://github.com/nejcm/market-bot/commit/1a79496efe531610d40007370f0aa48715e43b94))

## [1.15.3](https://github.com/nejcm/market-bot/compare/v1.15.2...v1.15.3) (2026-11-10)

### Bug Fixes

- **scoring:** persist forecast event origins; pool replay bodies (#196) ([2aea20c](https://github.com/nejcm/market-bot/commit/2aea20c25d0e038b993c2fe16d4e91272dec74fa))

## [1.15.2](https://github.com/nejcm/market-bot/compare/v1.15.1...v1.15.2) (2026-11-10)

### Bug Fixes

- **web-figures:** check figures co-cited with deterministic sources (#195) ([e901dd9](https://github.com/nejcm/market-bot/commit/e901dd9a64abfda5af7af91860d5e9061814258e))

## [1.15.1](https://github.com/nejcm/market-bot/compare/v1.15.0...v1.15.1) (2026-11-09)

### Bug Fixes

- console 500s, malformed alpha sidecars and a replayed prune path (#193) ([e19e082](https://github.com/nejcm/market-bot/commit/e19e082769ed25a7b46d9e12d6c810c1724d0170))

## [1.15.0](https://github.com/nejcm/market-bot/compare/v1.14.2...v1.15.0) (2026-11-09)

### Features

- **profile:** reuse non-sec web subject profiles by issuer report date (#192) ([0fc816a](https://github.com/nejcm/market-bot/commit/0fc816a8c0f6e11a6dad38e32b15d244cb5c6b4d))

## [1.14.2](https://github.com/nejcm/market-bot/compare/v1.14.1...v1.14.2) (2026-11-09)

### Bug Fixes

- **web-figures:** verify more web figures and fail closed on wrong units (#191) ([19619ed](https://github.com/nejcm/market-bot/commit/19619ed1d81f99cfa006f9003a05ed3c74e724f2))

## [1.14.1](https://github.com/nejcm/market-bot/compare/v1.14.0...v1.14.1) (2026-11-09)

### Bug Fixes

- **history:** stop passing prior-run item source ids to prompts (#186) ([e59700c](https://github.com/nejcm/market-bot/commit/e59700c44f9ed6cd779d7cd26c6e150833c21b23))

## [1.14.0](https://github.com/nejcm/market-bot/compare/v1.13.11...v1.14.0) (2026-11-09)

### Features

- **synthesis:** hint catalog tokens for typed figures during repair (#184) ([ed31afe](https://github.com/nejcm/market-bot/commit/ed31afe48116711b3852f439d273083fd49b17db))

### Bug Fixes

- **audit:** run warn rules on the same claim text as prune rules (#185) ([9605ece](https://github.com/nejcm/market-bot/commit/9605ece58856bd1899e687bfc90cf2b1c34f1a21))
- **eval:** count unprefixed catalog ids as metric references (#183) ([6c8dbaf](https://github.com/nejcm/market-bot/commit/6c8dbafccf6eecf6646eab447b36ec4527d9a640))
- **research:** name the field path of an unresolved metric token (#181) ([e9fe1c0](https://github.com/nejcm/market-bot/commit/e9fe1c0eec3af07c0199817973c69e9d826d67b9))
- **research:** publish a fixed gap when forecast disagreement fails (#180) ([7cada66](https://github.com/nejcm/market-bot/commit/7cada660f2283a11b1168d22b0cd69bf739a0446))
- **sec:** disclose ttm components that differ in concept or method (#179) ([93a54d9](https://github.com/nejcm/market-bot/commit/93a54d980751fad1a63fab88491f05a63165535f))
- **forecast:** stamp the info cutoff on unavailable baselines (#178) ([fecb3c1](https://github.com/nejcm/market-bot/commit/fecb3c1faccdbd01d06f4bf4c43ae46b6a930b9d))
- **runs:** list run dirs through one lister that skips shared state (#177) ([6a99a66](https://github.com/nejcm/market-bot/commit/6a99a664c647f31e4405f12490a7fff0577b37cb))
- **grid:** skip the model call when the forecast book is withheld (#176) ([832d3af](https://github.com/nejcm/market-bot/commit/832d3af3accd93fe5c0364097b252ced8371717d))

## [1.13.11](https://github.com/nejcm/market-bot/compare/v1.13.10...v1.13.11) (2026-11-09)

### Bug Fixes

- **artifacts:** fsync atomic writes and route shared writes through them (#171) ([b6a1d90](https://github.com/nejcm/market-bot/commit/b6a1d9027c01fb41df8eacccb92d9e1f4aa9e4ea))
- **forecast:** drop unbaselined grid ranges, reject duplicate grid ids (#170) ([8b1b8ad](https://github.com/nejcm/market-bot/commit/8b1b8adf0391e21a553cbd0a0307b5d6eda99065))
- **scoring:** cluster brier error by subject session, note ci limits (#169) ([6c1e83b](https://github.com/nejcm/market-bot/commit/6c1e83bd3991819e79c59a081a0d24c25c6c1089))
- **paths:** resolve every shared data path from one root (#168) ([957e9ae](https://github.com/nejcm/market-bot/commit/957e9ae452a77ed06d5bc58a3e3a3b847c702061))
- **research:** persist the run when post-synthesis steps throw (#167) ([72c2e87](https://github.com/nejcm/market-bot/commit/72c2e8704aed540e807edf9e3c7b536e0687fdd9))
- **web-figures:** drop failing quotes, keep code-rendered claims (#165) ([344a909](https://github.com/nejcm/market-bot/commit/344a9093149480393785e123858c966d72f8dcec))
- **audit:** stop counting index, form and product names as figures (#164) ([08ced2a](https://github.com/nejcm/market-bot/commit/08ced2a2bd04e7d5634d5206cf2fe6abb34ba834))

### Performance

- **replay:** reference cassette bodies instead of copying them (#172) ([fb2d1b5](https://github.com/nejcm/market-bot/commit/fb2d1b50d04919456de0681cbb4701dcb7d15840))

## [1.13.10](https://github.com/nejcm/market-bot/compare/v1.13.9...v1.13.10) (2026-11-07)

### Bug Fixes

- **web-figures:** parse glued sen and cents, withhold mixed currency (#162) ([7ad14b5](https://github.com/nejcm/market-bot/commit/7ad14b54177efd51085372c28078842575ba4a69))
- **web-figures:** check figures before point and percent unit words (#161) ([a859492](https://github.com/nejcm/market-bot/commit/a8594927a4f2a0f0dcd879b726d6cbbe02941926))
- **web-figures:** stop loose parses from verifying mismatched figures (#160) ([de3f3fd](https://github.com/nejcm/market-bot/commit/de3f3fd0ae19617005b34f8f1c0e207a362d1649))

## [1.13.9](https://github.com/nejcm/market-bot/compare/v1.13.8...v1.13.9) (2026-11-07)

### Bug Fixes

- **audit:** count compact amounts in the run's currency as figures (#159) ([e7158f3](https://github.com/nejcm/market-bot/commit/e7158f391218b812181a84215bb08bff09abaac1))

## [1.13.8](https://github.com/nejcm/market-bot/compare/v1.13.7...v1.13.8) (2026-11-07)

### Bug Fixes

- **valuation:** disclose unreconciled provider eps on issuer listings (#157) ([9fd4121](https://github.com/nejcm/market-bot/commit/9fd412181cfc56eb298f9426800a6163121c9869))
- **framework:** feed issuer report growth into the business framework (#156) ([a07bcbd](https://github.com/nejcm/market-bot/commit/a07bcbdaec92ba470e9f22cd11b6c897aa1e39df))

## [1.13.7](https://github.com/nejcm/market-bot/compare/v1.13.6...v1.13.7) (2026-11-07)

### Bug Fixes

- exchange benchmark for Bursa forecasts, performance and closes (#154) ([3d42ad6](https://github.com/nejcm/market-bot/commit/3d42ad684a036dc47d06d594c9c2bf98f79427dd))
- issuer net margin numerator and entity names counted as figures (#153) ([3be8ec3](https://github.com/nejcm/market-bot/commit/3be8ec3335c3f06bff0c9d71cf13b6674a604d82))

## [1.13.6](https://github.com/nejcm/market-bot/compare/v1.13.5...v1.13.6) (2026-11-06)

### Bug Fixes

- date trailing revenue multiples and name dated ids for dateless metric references (#152) ([01fccc0](https://github.com/nejcm/market-bot/commit/01fccc028c4d2d65b552f9eb7a04386878e21865))

## [1.13.5](https://github.com/nejcm/market-bot/compare/v1.13.4...v1.13.5) (2026-11-06)

### Bug Fixes

- **issuer:** withhold a parent-scope profit before tax row (#151) ([1a92db2](https://github.com/nejcm/market-bot/commit/1a92db26e548b929f2298b17024a0e31cb6215b8))

## [1.13.4](https://github.com/nejcm/market-bot/compare/v1.13.3...v1.13.4) (2026-11-06)

### Bug Fixes

- **issuer:** render per-share subunit asides without parentheses (#150) ([951331e](https://github.com/nejcm/market-bot/commit/951331e81c45a0997079f250e89ea504eced9049))

## [1.13.3](https://github.com/nejcm/market-bot/compare/v1.13.2...v1.13.3) (2026-11-06)

### Bug Fixes

- **web-figures:** check both endpoints of a dash range (#149) ([db1599c](https://github.com/nejcm/market-bot/commit/db1599c949c09bb0cf863e8bfe9598d6fca0a122))

## [1.13.2](https://github.com/nejcm/market-bot/compare/v1.13.1...v1.13.2) (2026-11-06)

### Bug Fixes

- **issuer:** withhold issuer report figures of unproven accounting scope (#147) ([353c488](https://github.com/nejcm/market-bot/commit/353c488d4a88d9bac0b1d48dbd7824adbbd504b9))
- **issuer:** withhold provider eps that the issuer report contradicts (#146) ([edd0c17](https://github.com/nejcm/market-bot/commit/edd0c17012eebb655f36bc2f150976f796ed4c45))

## [1.13.1](https://github.com/nejcm/market-bot/compare/v1.13.0...v1.13.1) (2026-11-06)

### Bug Fixes

- **web-figures:** withhold ambiguous table structure and signs (#144) ([fff4c02](https://github.com/nejcm/market-bot/commit/fff4c02f56d67e2c2d69ce5248311af0f8065352))
- **valuation:** withhold when reporting currency differs from quote (#143) ([0768c1b](https://github.com/nejcm/market-bot/commit/0768c1ba50c23e2f2a2d13d189a9489b84ccca66))

## [1.13.0](https://github.com/nejcm/market-bot/compare/v1.12.5...v1.13.0) (2026-11-06)

### Features

- **equity:** research non-sec listings with quote-checked figures (#142) ([3c66b18](https://github.com/nejcm/market-bot/commit/3c66b184207a032d8934e55a7bd43dba08ad6d26))

## [1.12.5](https://github.com/nejcm/market-bot/compare/v1.12.4...v1.12.5) (2026-11-05)

### Bug Fixes

- **console:** show the frozen price date on financial lens tiles (#140) ([00b23f0](https://github.com/nejcm/market-bot/commit/00b23f0f5bb584467ff12dffddb102e268e6ec97))
- **valuation:** stop publishing stale fy-as-ttm workbench multiples (#139) ([8089d46](https://github.com/nejcm/market-bot/commit/8089d46893cee238e8b6f336211334c2cd05b2e3))

## [1.12.4](https://github.com/nejcm/market-bot/compare/v1.12.3...v1.12.4) (2026-11-05)

### Bug Fixes

- **synthesis:** fix every malformed metric reference in one repair (#137) ([6c9b209](https://github.com/nejcm/market-bot/commit/6c9b209d8379f8a3e696b4871ead9e82c3c9e9e0))
- **grid:** issue events only when each leg's closes were collected (#136) ([19e4cd2](https://github.com/nejcm/market-bot/commit/19e4cd2d2f7b5cdb5364a2b35c06a71f846fa6e7))

## [1.12.3](https://github.com/nejcm/market-bot/compare/v1.12.2...v1.12.3) (2026-11-05)

### Bug Fixes

- **valuation:** price annual rows at the period's first annual report (#134) ([d4ce103](https://github.com/nejcm/market-bot/commit/d4ce1031e47a85b2aef5eb43a2a12313ba8f5349))
- **valuation:** withhold annual per-share inputs on an older share basis (#133) ([8c5442b](https://github.com/nejcm/market-bot/commit/8c5442b58d48da8527b430f10092ec934bb7855d))
- **prices:** stop re-applying splits to already adjusted yahoo closes (#132) ([bb731ce](https://github.com/nejcm/market-bot/commit/bb731ced2a36398ca268783cf3035d6c4288d8ec))

## [1.12.2](https://github.com/nejcm/market-bot/compare/v1.12.1...v1.12.2) (2026-11-05)

### Bug Fixes

- **sec:** flag pre-recast debt paired with restated continuing revenue (#131) ([492fd2f](https://github.com/nejcm/market-bot/commit/492fd2f67b4f0c542e5c74835da8359a318ba559))
- **sec:** reuse debt-face linkbases to prove older interim capex (#129) ([6ee5f4d](https://github.com/nejcm/market-bot/commit/6ee5f4d64f6d0142275368305953c266638c306d))
- **sec:** prove interim capex scope from the quarterly calc linkbase (#128) ([4c12191](https://github.com/nejcm/market-bot/commit/4c121911ab07cc0ff4700621c206012dff0364bc))

## [1.12.1](https://github.com/nejcm/market-bot/compare/v1.12.0...v1.12.1) (2026-11-04)

### Bug Fixes

- **sec:** withhold FCF when capex scope can't match continuing cash flow (#127) ([806a14a](https://github.com/nejcm/market-bot/commit/806a14ae623e8ebd1f2eb01392f8033b99d79236))

## [1.12.0](https://github.com/nejcm/market-bot/compare/v1.11.2...v1.12.0) (2026-11-04)

### Features

- **sec:** add value-level ledger and diff to sweep:sec (#125) ([c3afc11](https://github.com/nejcm/market-bot/commit/c3afc11fa8610aed4b305821f19a5b3f7432c3c7))

## [1.11.2](https://github.com/nejcm/market-bot/compare/v1.11.1...v1.11.2) (2026-11-04)

### Bug Fixes

- **sec:** prove cross-filing debt and eBay short-term investments (#124) ([00566b4](https://github.com/nejcm/market-bot/commit/00566b420fdab0e8db47b04dbeefef75abfbde40))

## [1.11.1](https://github.com/nejcm/market-bot/compare/v1.11.0...v1.11.1) (2026-11-03)

### Bug Fixes

- **sec:** withhold conflicting or cross-filing debt (#123) ([df1324b](https://github.com/nejcm/market-bot/commit/df1324b0df35526b77f61b20214f86661fcba657))

## [1.11.0](https://github.com/nejcm/market-bot/compare/v1.10.1...v1.11.0) (2026-11-03)

### Features

- **sec:** prove zero debt from the filing's xbrl instance (#122) ([98c2cbf](https://github.com/nejcm/market-bot/commit/98c2cbf5e896143949936cc453d6231f68086ce5))

## [1.10.1](https://github.com/nejcm/market-bot/compare/v1.10.0...v1.10.1) (2026-11-03)

### Bug Fixes

- **sec:** withhold debt when a later comparative recasts liabilities ([8ee60e3](https://github.com/nejcm/market-bot/commit/8ee60e3f4ad33968d44008fcc5a8f4bc90ffeaca))
- **sec:** keep derived pretax income within one scope ([9fa8b97](https://github.com/nejcm/market-bot/commit/9fa8b977b9b09b36b28fcaa3872d199dbe52bbf2))

## [1.10.0](https://github.com/nejcm/market-bot/compare/v1.9.0...v1.10.0) (2026-11-02)

### Features

- **profile:** reconcile profile gaps against published sections ([36504cf](https://github.com/nejcm/market-bot/commit/36504cf3bf42ddae2247cc3298030cecff90f5b0))
- **audit:** classify peer-median claims with a model stage ([6c2e893](https://github.com/nejcm/market-bot/commit/6c2e8930e664e9b109e5792fe97aa38d16521450))
- **sec:** require same-filing text before publishing zero debt ([913a9ef](https://github.com/nejcm/market-bot/commit/913a9ef5a890a9a027e397423b96b8a22be4056e))
- **sec:** prove historical debt from each instant's own filing face ([bac59f1](https://github.com/nejcm/market-bot/commit/bac59f1224e42451162757e41071519165251a4f))

### Bug Fixes

- **sec:** label the text-proven zero debt and show its quote ([03bae85](https://github.com/nejcm/market-bot/commit/03bae8548a02f23149bb6b39bd0aad7a9aec00e0))
- **events:** format consensus estimates and declare no currency ([c4ec6d9](https://github.com/nejcm/market-bot/commit/c4ec6d97b8a24709b5ef80f313c562b22da64ec1))
- **report:** show timing unavailable for unknown earnings timing ([75c1b7f](https://github.com/nejcm/market-bot/commit/75c1b7feacf0f43392afe513963f551be26d4039))
- **console:** caption quote time only on price-dated metrics ([2e602e3](https://github.com/nejcm/market-bot/commit/2e602e3823f5b820399ffc585cbdcc326d435377))
- **sec:** drop the stale gap when a continuing series just ended ([9318778](https://github.com/nejcm/market-bot/commit/9318778e214690c5dcbf0ff8825bb9cebc7c4487))
- **sec:** require calc proof for the mrk d&a component sum ([ed9b590](https://github.com/nejcm/market-bot/commit/ed9b59054135ec7c07e9bdcf78c4defe40aef195))
- **sec:** make loans, mortgages, notes and advances need cover ([e56eb2b](https://github.com/nejcm/market-bot/commit/e56eb2b286392fd352c4f64af371c34a86bf7bb3))
- **ev:** state that preferred, nci and temp equity are carrying amounts ([cfeeee1](https://github.com/nejcm/market-bot/commit/cfeeee1af53364f87c8cd6c26de45822df811919))
- **sec:** require calc proof before the d&a face pair drops its note ([743ade5](https://github.com/nejcm/market-bot/commit/743ade5d6d81f972a964f9eab5c56e58a9836329))
- **sec:** read d&a through the full ocf calculation network ([721494e](https://github.com/nejcm/market-bot/commit/721494e2d2af5b05baa191ec3a6f3bccc08f3f61))
- **sec:** let a 10-k's own subsequent-event facts keep ttm = fy ([a442c8d](https://github.com/nejcm/market-bot/commit/a442c8d7f287c03021e7d0f9e6324423bc752929))
- **report:** scope profile gaps to the evidence the profile read ([666545d](https://github.com/nejcm/market-bot/commit/666545d5acbb7e63314547aa064b81407e209176))
- **metrics:** date provider p/e and yield by the quote, not the fetch ([26a58ae](https://github.com/nejcm/market-bot/commit/26a58aea4fb5ba9f4269cad2842a095062ffbfb1))
- **metrics:** label price-relative ratios with the quote date ([da4d222](https://github.com/nejcm/market-bot/commit/da4d222bf1d57845822a33229468d5593d7b0c12))
- **sec:** carry provenance on debt maturity rows ([861a3f7](https://github.com/nejcm/market-bot/commit/861a3f7445555d02f919dfb79b0cfeeb25dea92e))
- **sec:** keep an overdraft beside another facility in the proof ([9270cda](https://github.com/nejcm/market-bot/commit/9270cdaa18947b64b7a88d73ee7020d2ce0a6fb6))
- **events:** keep the provider earnings date outside the setup window ([5c21709](https://github.com/nejcm/market-bot/commit/5c21709a91a39aa821a9a6633407f2d11b75d5f7))
- **sec:** treat bank overdrafts as borrowings in the zero-debt proof ([79e4fc9](https://github.com/nejcm/market-bot/commit/79e4fc904c836b5f13b4cfa3efbd55da7b3112c2))
- **sec:** treat letterless prior-column face labels as blank ([a72fb92](https://github.com/nejcm/market-bot/commit/a72fb9265246b83ddc3ad06e5dccbb7b08ce5926))
- **sec:** recover debt when a newer filing repeats it partially ([c6406bb](https://github.com/nejcm/market-bot/commit/c6406bbdbb59faabdfafbd6b574cd3e8069c7963))
- **sec:** withhold workbench ev when cash or debt lags the row ([20a4429](https://github.com/nejcm/market-bot/commit/20a442914f5e956202d66f466823da87f711254e))
- **sec:** declare stale revenue at 180 days on the canonical-only path ([22ab0d6](https://github.com/nejcm/market-bot/commit/22ab0d6c207dd6dcfc63df0be2d7245b9c75e4e6))
- **sec:** let a later domestic + foreign pair restate pretax totals ([b9e8775](https://github.com/nejcm/market-bot/commit/b9e8775452229a7489ebca42a6b269e1a08ef9ea))
- **sec:** withhold stale flow series from canonical metrics ([8785654](https://github.com/nejcm/market-bot/commit/87856544716e2c4ca2d25b335f46439476e61deb))

## [1.9.0](https://github.com/nejcm/market-bot/compare/v1.8.0...v1.9.0) (2026-10-31)

### Features

- **sec:** publish fy ttm, header-only filings, d&a linkbase proof ([8f4ee41](https://github.com/nejcm/market-bot/commit/8f4ee41ac6d43517d18614ded0f49ccbae24df3d))

### Bug Fixes

- close pr review findings on debt, ttm, staleness and linkbase ([aab872f](https://github.com/nejcm/market-bot/commit/aab872fc9bff16e20db15fa2f67f7b45e484bc66))
- **sec:** withhold stale series and held-for-sale recast debt ([fd72634](https://github.com/nejcm/market-bot/commit/fd72634f612b73f089572ea47afdc42e3860b457))
- **sec:** derive pretax income from domestic and foreign components ([4036bb0](https://github.com/nejcm/market-bot/commit/4036bb031c4277cd460d7c83cba7c3518c74fc14))
- **sec:** prove debt faces and withhold held-for-sale debt ([ddc36ce](https://github.com/nejcm/market-bot/commit/ddc36ce817298a6a86b305b5a786c02a3364e397))
- **sec:** check off-face debt totals and flag uncited peer medians ([db73c2f](https://github.com/nejcm/market-bot/commit/db73c2ff77929c458cebf77525dcf8e7615d20fe))
- **sec:** switch revenue concept on a proven same-filing dual tag ([31adc1f](https://github.com/nejcm/market-bot/commit/31adc1f1ce194945728002bae4cc268ecd04c3fa))
- **sec:** settle debt scope and d&a sums from the filing face ([2af647e](https://github.com/nejcm/market-bot/commit/2af647efe34a60288fdf03f5460344278e989618))
- **prompts:** pass prior-run gaps as re-check context ([ac548dc](https://github.com/nejcm/market-bot/commit/ac548dcde0ce1e8cd4a4fe5493fba65e88fbfb53))
- **sec:** check complete debt against same-filing face rows ([9cf7b6f](https://github.com/nejcm/market-bot/commit/9cf7b6fded4fc1599c6e26aa4bbd3fa5be33c1ee))

## [1.8.0](https://github.com/nejcm/market-bot/compare/v1.7.0...v1.8.0) (2026-10-28)

### Features

- **scripts:** add sweep:packets and a hand-checked sec reference set ([9f0d81a](https://github.com/nejcm/market-bot/commit/9f0d81a31125aa5537f7be4c83e43ce9dfc52232))
- **sec:** project segment results and comparatives from inline xbrl ([799786f](https://github.com/nejcm/market-bot/commit/799786fbbfe7067fb3506880e4599ac9864440e4))
- **analytics:** record per-call model usage and add agent guidance docs ([a39f6f1](https://github.com/nejcm/market-bot/commit/a39f6f1fa90e60cde12fe487545d6df2ed1cc896))
- **valuation:** add peer-implied range and ttm revenue multiples ([13c3f56](https://github.com/nejcm/market-bot/commit/13c3f56269d75a98f665b9ae917a8ed20cd3790f))

### Bug Fixes

- **report:** cite regime drivers and sum two-line d&a ([e86b596](https://github.com/nejcm/market-bot/commit/e86b5960eec3109d1588cc0996e1b66963be07ef))
- **prompts:** drop prior and inherited gaps computable from inputs ([e7c3ab6](https://github.com/nejcm/market-bot/commit/e7c3ab6fd5b2e2e82e7c1c2f634adf9fa89040b0))
- **statements:** publish cash-flow amortization in d&a ([498ff2f](https://github.com/nejcm/market-bot/commit/498ff2fd548c99416d4d5b22a8211f7d0665134b))
- **lens:** disclose current equity and require exact identities ([fb7850c](https://github.com/nejcm/market-bot/commit/fb7850cfe335da13db8d08655211003f0bfc5c93))
- **valuation:** net debt not applicable for depository issuers ([078dd53](https://github.com/nejcm/market-bot/commit/078dd53beb3c480cf1f07bb4881299092a13cd55))
- **prompts:** check sourced values before declaring data gaps ([0c22e82](https://github.com/nejcm/market-bot/commit/0c22e827dbf458b337a93bc71db3c286431d9642))
- **sec:** refine d&a and face-statement debt recovery ([d75d96c](https://github.com/nejcm/market-bot/commit/d75d96c5d26cb2972ca51c8ffda7c0852d983093))
- **sec:** withhold capex beside unrecognized plant extensions ([1512e7c](https://github.com/nejcm/market-bot/commit/1512e7c5cadebce48a113acb4495903e8467a7b8))
- **sec:** anchor filing sections better and collect geographic revenue ([6e80ced](https://github.com/nejcm/market-bot/commit/6e80cedc42128bf5b7218051e1f8be44e6814cbf))
- **sec:** declare d&a gaps, flag segment renames and fix roic tax rate ([45c1471](https://github.com/nejcm/market-bot/commit/45c1471a3ea28d0e587f6061b57254ac457f7763))
- **sec:** tighten d&a and debt scope proofs and roic invested capital ([10e1d91](https://github.com/nejcm/market-bot/commit/10e1d910898dfb9e10de84e047f3d81460534cb4))
- **sec:** date periods across alias tags and treat ratios as quantified ([934cac4](https://github.com/nejcm/market-bot/commit/934cac4ca34b95162d01174cf0b508418c05d082))
- **sec:** keep metrics in one accounting scope ([96f3efb](https://github.com/nejcm/market-bot/commit/96f3efb538b49dbba337f1c639d562068c5b92a3))
- **valuation:** complete the ev bridge ([a59acd3](https://github.com/nejcm/market-bot/commit/a59acd304a8ce8d27b17bf872a139434304dfeeb))
- **sec:** keep section packets and withhold incomplete debt ([1885fb6](https://github.com/nejcm/market-bot/commit/1885fb636572852e8141e9281c31632c0eb250e0))
- **report:** reject placeholders and withhold negative-capex fcf ([396d130](https://github.com/nejcm/market-bot/commit/396d1300c96290a63704e33dac8aacdaf2bd541b))
- **forecast:** align baselines and confirm earnings dates ([72befcb](https://github.com/nejcm/market-bot/commit/72befcb58a66476861f723e05d221830e29cf42c))
- **forecast:** define grid range bands and issuable coverage ([d141081](https://github.com/nejcm/market-bot/commit/d141081a4329457ffe690bfe46fd12e0b83dbd09))
- **report:** triage forecast gaps and tidy report output ([6d9c6d1](https://github.com/nejcm/market-bot/commit/6d9c6d1aa36a68a3eac7faa77a9023e72335fb59))

## [1.7.0](https://github.com/nejcm/market-bot/compare/v1.6.0...v1.7.0) (2026-10-21)

### Features

- forecast baseline, eval ablation and structured metric references (#112) ([2e01832](https://github.com/nejcm/market-bot/commit/2e0183200d5cfb24353409b6bbc8fa00947bbbbd))

## [1.6.0](https://github.com/nejcm/market-bot/compare/v1.5.4...v1.6.0) (2026-10-20)

### Features

- **console:** research console v2 (#111) ([339ff6d](https://github.com/nejcm/market-bot/commit/339ff6dbaa3855403db79126fec8cb9e45bc65ad))

## [1.5.4](https://github.com/nejcm/market-bot/compare/v1.5.3...v1.5.4) (2026-10-20)

### Bug Fixes

- **forecast:** kind-aware base rate telemetry, citation classes, catalyst and split gaps (#110) ([1f19f10](https://github.com/nejcm/market-bot/commit/1f19f1039572858fa42eefbd78cb25f78c011f1a))

## [1.5.3](https://github.com/nejcm/market-bot/compare/v1.5.2...v1.5.3) (2026-10-20)

### Bug Fixes

- **synthesis:** anchor range forecasts to the ±1σ base rate (#109) ([579d631](https://github.com/nejcm/market-bot/commit/579d631b0f3f5d9feb6b1be6adcd6575940db8ae))

## [1.5.2](https://github.com/nejcm/market-bot/compare/v1.5.1...v1.5.2) (2026-10-20)

### Bug Fixes

- AMD run-review follow-ups (#108) ([4d14b40](https://github.com/nejcm/market-bot/commit/4d14b40a69d3f73c70d738b75a00152160be2143))

## [1.5.1](https://github.com/nejcm/market-bot/compare/v1.5.0...v1.5.1) (2026-10-19)

### Bug Fixes

- AMD deep run-review fixes (gap cause, provenance, web profile, eval tooling) (#107) ([6190713](https://github.com/nejcm/market-bot/commit/61907139d74a8e126f01c21b994314e5a94bb528))

## [1.5.0](https://github.com/nejcm/market-bot/compare/v1.4.0...v1.5.0) (2026-10-17)

### Features

- **news:** same-day grace window and title/symbol floor (#106) ([b435cfe](https://github.com/nejcm/market-bot/commit/b435cfe540a1145ebe6c3b6bfbb8486eb386dfc8))

## [1.4.0](https://github.com/nejcm/market-bot/compare/v1.3.0...v1.4.0) (2026-10-16)

### Features

- **replay:** iterate on real run data in seconds instead of 12-minute live runs (#105) ([4477fd4](https://github.com/nejcm/market-bot/commit/4477fd460cf364087bda190ffa3eaf30a627e4a4))

## [1.3.0](https://github.com/nejcm/market-bot/compare/v1.2.2...v1.3.0) (2026-10-16)

### Features

- deterministic metric engine with narrative metric references (#104) ([426c7bc](https://github.com/nejcm/market-bot/commit/426c7bcb433424b677f9a9645581f6c6582bcc42))

## [1.2.2](https://github.com/nejcm/market-bot/compare/v1.2.1...v1.2.2) (2026-10-14)

### Bug Fixes

- **capital-ownership:** select only year-length annual facts (#103) ([dd42fe0](https://github.com/nejcm/market-bot/commit/dd42fe0225f426be30498d301db64427900446a4))

## [1.2.1](https://github.com/nejcm/market-bot/compare/v1.2.0...v1.2.1) (2026-10-14)

### Bug Fixes

- payout gap staleness, peer median basis, earnings date conflicts (#102) ([eed8bbf](https://github.com/nejcm/market-bot/commit/eed8bbf1376844c02f6e8179653c3d5b1d53fdfe))

## [1.2.0](https://github.com/nejcm/market-bot/compare/v1.1.0...v1.2.0) (2026-10-14)

### Features

- **skills:** write run-review report to .reviews, digest in chat ([4c969b6](https://github.com/nejcm/market-bot/commit/4c969b605600216c6bc40e81da6952dc5dbcb8fc))

### Bug Fixes

- **skills:** tighten run-review report file and digest rules ([34c9f81](https://github.com/nejcm/market-bot/commit/34c9f81f5df515e2b7ea0bb2340602d65091edc6))

## [1.1.0](https://github.com/nejcm/market-bot/compare/v1.0.0...v1.1.0) (2026-10-14)

### Features

- **release:** add semver releases and tag runs with app version ([649da92](https://github.com/nejcm/market-bot/commit/649da9279c2b0f7dda415c49ae9bf7d62184015a))
