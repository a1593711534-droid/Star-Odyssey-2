# Star Odyssey II · 星際迷航

[開啟遊戲](https://a1593711534-droid.github.io/Star-Odyssey-2/) · [檢視部署](https://github.com/a1593711534-droid/Star-Odyssey-2/actions)

從地球上空出發，駕駛 Odyssey 探索太陽系。使用支援 WebGL 2 的現代瀏覽器。觸控裝置建議橫放。首次操作後瀏覽器才會播放聲音。

## 第一次航行

1. 按 **M** 開啟星圖，選「月球」→「近飛」→ 自駕上限 **1 c** →「自動駕駛」。抵達後會在月面上方約 12 km 保持高度。用 **C** 進入艦橋，拖曳環視，雙擊回正。
2. 在星圖選「地球」或「木星」→「近飛」→「星際穿梭」。按 **R** 觀察環境估算值。也可切換成「指定高度」，以公里輸入，畫面會列出採用的安全高度。
3. 想看完整環帶，選「土星」→「遠觀」。想接近環面，選「深空」→「土星 B 環近飛」或「卡西尼縫」。造訪過的天體會保存在瀏覽器的本機儲存空間。

**自駕上限為零時，飛船會待命。** 點左下角速度可以直接選檔或輸入 km/h、km/s、c。按 **P** 解除自駕會保留當下航速，按空白鍵才會緊急煞車。星際穿梭使用獨立的曲率推進。

## 看天體的頂部、底部或背面

在地球上空停穩後，直接按 **Page Up** 飛到北極，再按 **Page Down** 飛到南極。觸控裝置可點「星圖」旁的「**天體地圖**」，再點「北極」「南極」或「背面」。背面取目前正下方位置的對跖點。

1. 按 **G** 開圖。如果仍在手動飛行，會先煞停。藍點是艦艇正下方，深色是開圖當時的夜側，金色虛線是預計繞行路線。
2. 選「原高度」「全貌」或「近飛」。點地圖任一位置就會出發。也可用方向鍵每次移動 5°，按住 Shift 每次 1°，再按 Enter。需要看清暗側地形時可啟用「暗面增亮」。
3. 按 **P**、空白鍵或「中途停留」可沿途煞停。抵達後，艦艇會跟著天體自轉，保持在選定經緯度上方。要看鄰近區域，輔助駕駛停穩時可用 **I / K** 向北或南移動最多 30°，**Z / X** 向西或東出發繞行 30°。在極點以零度經線為方向基準。

| 繞行模式 | 適合情境 | 遊戲時鐘 |
| --- | --- | --- |
| 快速 · 場推進（預設） | 立即換觀測角度，沿用遊戲的科幻推進 | 正常 |
| 1 g · 縮時 | 想限制加速度與速度，並縮短等待 | 按航段快轉，最高 3,600 倍，同步推進天體位置及自轉，停穩後恢復正常 |
| 1 g · 實時 | 想完整經歷航程 | 正常，跨越行星可能需數小時至多天 |

這是持續推進的輔助飛行。導航在天體自轉座標系規劃升降與大圓弧線，保留地形和星環間隙。兩種 1 g 模式採用相同航跡，相對地表的速度上限為 1 km/s，繞行加速度計入轉彎所需的向心加速度。重力和自轉由輔助系統另行配平，1 g 未包含這部分所需的推力。遊戲未解算燃料消耗或無動力軌道轉移。

地圖只為當前天體繪製，使用模型的星心緯度和東經。已有影像的天體沿用合成貼圖，其他天體標示「模型經緯網」。小天體的形狀、自轉軸和經度起點可能採近似值。大氣、雲帶和風暴也會使實際視野與底圖有差異。深空區域航點沒有地表地圖。

## 試飛土衛六與海王星

按 **M** 搜尋「**甲烷雨**」，點「土衛六」後會自動選好「海岸甲烷雨」。按「星際穿梭」到海岸上方 6 km，再按 **C**，從弧形艦橋舷窗看雨滴滑落。按 **R** 可看模擬雨勢和正下方的雷達分類。按 **G** 切到「麗姬亞海」或「克拉肯海」看海岸全貌。地圖上的深藍色代表雷達推定的液態烴區域。

搜尋「**大黑斑**」後點「海王星」，先遠觀，再按 **G** 選「南緣伴雲」飛到雲頂上方 34 km。按 **R** 可看風速與雲流強度。這一帶以航海家二號 1989 年飛越時的景象為原型，[哈伯望遠鏡在 1994 年已看不到當年的大黑斑](https://science.nasa.gov/missions/hubble/hubble-tracks-the-lifecycle-of-giant-storms-on-neptune/)。

## 十一個指定觀測點

按 **M** 選天體，在「觀測位置」選下列地點，再選「星際穿梭」或有速度上限的自動駕駛。進場時會繞到指定地點上方。畫面標示「觀測增亮」時會補光，方便查看夜側地形和極區。

| 天體 | 觀測位置 | 停留高度 | 畫面依據 |
| --- | --- | ---: | --- |
| 土衛六 | 麗姬亞海 | 525 km | [Ligeia Mare](https://planetarynames.wr.usgs.gov/Feature/14400) 取北緯 79.7°、東經 112.1° |
| 土衛六 | 克拉肯海 | 1,150 km | [Kraken Mare](https://planetarynames.wr.usgs.gov/Feature/14399) 取北緯 68°、東經 50° |
| 土衛六 | 海岸甲烷雨 | 6 km | 麗姬亞海南岸，依[甲烷循環](https://science.nasa.gov/photojournal/titan-lakes/)設計的虛構雨區 |
| 海王星 | 大黑斑 · 1989 | 11,400 km | [南緯 22.5°](https://science.nasa.gov/photojournal/neptune-through-a-clear-filter/)，寬度約為[地球直徑](https://science.nasa.gov/mission/voyager/fact-sheet/) |
| 海王星 | 南緣伴雲 | 34 km | [伴隨風暴的白色雲帶](https://science.nasa.gov/photojournal/neptune-3/)，位置與雲流示意 |
| 木衛一 | 佩雷火山 | 365 km | [航海家 1 號的傘狀噴發柱](https://science.nasa.gov/photojournal/eruption-of-pele/)，高約 300 km。依 [USGS 中心座標](https://planetarynames.wr.usgs.gov/Feature/4638) 將西經 255.28° 換為東經 104.72°，南緯 18.71° 近似為星心緯度 |
| 土衛二 | 南極冰泉 | 150 km | [卡西尼號觀測的噴流](https://science.nasa.gov/resource/bursting-at-the-seams-the-geyser-basin-of-enceladus/)與[四道虎紋裂隙](https://science.nasa.gov/mission/cassini/science/enceladus/) |
| 火星 | 奧林帕斯山 | 535 km | MOLA 地形與山頂破火山口，[USGS 座標](https://planetarynames.wr.usgs.gov/Feature/4453) |
| 火星 | 水手號峽谷 | 305 km | MOLA 地形與峽谷坡面，[USGS 座標](https://planetarynames.wr.usgs.gov/Feature/6288) |
| 木星 | 北極氣旋群 | 25,000 km | 依[朱諾號觀測](https://science.nasa.gov/resource/a-new-view-on-jupiters-north-pole/)重建中央氣旋和外圈八個氣旋 |
| 土星 | 北極六角風暴 | 41,000 km | 依[卡西尼號觀測](https://science.nasa.gov/resource/vortex-and-rings/)重建北緯約 77° 的六角噴射氣流與極渦 |

選木星「近飛」可在雲頂上方 30 km 觀察雲海和雲內放電，按 **R** 查看模擬雷暴活動。現象參考[朱諾號拍攝的閃電](https://science.nasa.gov/photojournal/nasas-juno-mission-captures-lightning-on-jupiter/)和[對流雲頂](https://science.nasa.gov/photojournal/jupiters-pop-up-clouds/)。雲層用光線步進取樣，風暴形狀、顏色、流速、活動百分比、閃電時序和艙內聲響均為遊戲模擬，不代表即時天氣。兩個北極觀測點使用示意色彩。

在星圖搜尋「佩雷」或「冰泉」，選取衛星，再選同名觀測位置。這兩站從側面看噴流。按 **G** 看橙色噴發區與金色側觀點，按 **R** 看至噴發區中心的直線距離。按 **C** 從艦橋觀察。木衛一採低音脈動，土衛二加入鐘聲與泛音，另有艦橋通風聲和隨推進方向變化的立體聲。配樂與機艙音效由 Web Audio 合成。

噴發區會跟著天體轉動。佩雷採簡化的上升、展開與回落曲線，土衛二以四條約 135 km 的裂隙分布多束冰粒。模型以粒子抽樣呈現，動畫加速，個別噴口位置、流速、顏色與亮度皆為示意。遊戲沒有即時噴發資料，也未模擬粒子與艦艇的碰撞。

一般遠觀、近飛和指定高度優先從來向一側抵達，可能遇上夜面。高速自駕在末段逐步收小減速力，抵達前以有限角速度調整觀測姿態。按 **P** 可取消自駕。穿梭退出時不再用全畫面白光遮蓋轉向。

高速視覺只對遙遠的背景星空做簡化光行差與色移。太陽球體、光暈、行星和導航框共用幾何視線，避免單一光源分離。這項取捨保留瞄準方向，未計算整個場景的相對論影像或光行時延遲。

### 雷達與氣象模型的限制

- 土衛六北極底圖依 [Cassini RADAR PIA17655](https://science.nasa.gov/photojournal/titans-north/)（NASA/JPL-Caltech/ASI/USGS，2004–2013 年資料）提取。取原始 5000 × 4891 JPEG 的經緯網估算北極立體投影，兩像素一格，僅截取北緯約 56° 以北。用 [轉換腳本](tools/titan.js) 依藍色與黃褐色區分湖海和陸地。灰階參考線、影像邊界與未覆蓋區可能造成錯分或缺值。將 USGS 西經換成東經，以星心緯度近似原緯度。海岸、地表粗糙度與湖面反光包含程序細節，不提供測高或海深。碰撞仍用原來的三軸橢球。第一次接近才下載約 506 KB 的壓縮雷達網格，失敗時保留原雲層並提示。
- [土衛六的霧霾遮蔽可見光](https://science.nasa.gov/saturn/moons/titan/facts/)。遊戲為了看清海岸而疊加雷達分類和增亮效果。局部陣雨隨距離、高度和時間變化。雨絲、玻璃水滴、打在艦體上的聲音、配樂與海王星流雲都屬演繹。風暴以模型東經 18° 對齊既有貼圖，沿天體自轉，沒有預測實際風暴漂移或壽命。感測器中的雨勢和雲流百分比為遊戲內相對強度。
- 重新製作北極分類網格時，把原尺寸 JPEG 存成 `PIA17655.jpg`，在可用 sharp 0.34.5 的環境執行 `node tools/titan.js PIA17655.jpg`。一般遊戲建置使用現成的 `titan-north.bin`。

## 先試一趟慣性飛行

在地球上空按 **B**，或點右下「輔助駕駛」切換至「慣性飛行」。按住 **W** 三秒後放開，再按住 **D** 轉動艦首。白色準星跟著艦首，綠色圓圈標出實際航向，移出視野則顯示綠色箭頭。右下角顯示兩者的夾角。轉過 90° 後，艦體會相對艦首倒飛。

- **輔助駕駛** 預設開啟。重力已配平、無阻力、艦體完好時，從靜止加到 500 km/h 約需 14.16 秒，從該速度煞停約需 984 m。
- **強引力區** 手動輔助的持續配平上限設為 0.8 g，達 90% 時預警。超過上限的向量加速度會累積為漂移，實速可能超出推進上限。按 **R** 看引力和剩餘加速度。按空白鍵煞停，啟用緊急配平，重新推進即可解除。自駕、定點觀測和緊急配平由獨立的科幻輔助系統抵消重力。
- **慣性飛行** 解除定點觀測。W／S 前推或反推，Z／X 左右平移，I／K 上下平移。鬆開後停止推進，重力及大氣仍會影響速度。多軸合計最多 1 g，按住 Shift 可減至一成。觸控可長按左下六個方向鍵。直接選檔或按空白鍵會交回輔助駕駛，煞車時會沿當前速度的反方向施力。
- **自動駕駛** 會先消除明顯偏離航線的原始速度，再依航段距離、速度上限及推力預算安排加速、巡航、減速。短程可以直接從加速轉為減速。自駕及穿梭結束會回到輔助駕駛。
- **煞停與預警** 左下數字假設現在按下煞車、重力配平且無阻力，使用直線估計。碰撞預警則以當下相對速度，向前掃掠 30 秒內的已載入固體天體。預警不含星環與氣體，不會代替玩家煞車。進入大氣、轉向或繼續加速都會改變結果。

## 手動駕駛與附近天體

- **先設上限，再推進**。手動上限預設 500 km/h。用 **[** 降一檔、**]** 升一檔，或點速度數字輸入精確上限。提高上限不會自行起飛，降到實速以下會逐漸減速。按住 **W** 加速、**S** 減速，鬆開維持巡航指令。按住 **Shift** 可用十分之一的調速幅度。空白鍵煞停後保留上限。大字顯示實際相對速度。
- 在輔助駕駛按 **P** 會沿用手動上限開始自駕。從星圖出發可另選自駕上限，航行中 **W / S** 調整自駕上限，低速每次 50 km/h，按住 **Shift** 為 5 km/h。
- **A / D** 逐漸加速至每秒 12°，放開後收穩。按住 **Shift** 精細轉向，放大視野時轉速也會降低。白色準星指向艦首，與金色目標框重疊時會隱藏。
- 雷達依艦艇到各天體表面的距離排序，排除已鎖定目標與示意航點，再用藍色標出最近的四個天體。視野內顯示圓圈，視野外顯示箭頭。點擊任一標記只會鎖定，原有自駕會解除並保留航速。按 **T** 對準後手動加速，也可選 **P** 自駕或 **J** 穿梭。
- 背景執行緒按日距範圍載入可能相關的小天體資料。初次載入、快速移動或連線中斷時先顯示已取得的結果。距離依目前遊戲星曆、測高與半徑估算，軌道近似誤差仍會影響排序。穿梭時暫停顯示附近標記，抵達後恢復。

| 操作 | PC | 觸控 |
| --- | --- | --- |
| 轉向或調整視野 | A / D、方向鍵或外觀拖曳，右鍵環視 | 外觀拖曳轉向，艦橋或自駕時拖曳環視 |
| 變焦與復位 | 滾輪，雙擊復位 | 雙指縮放，雙擊復位 |
| 輔助／慣性切換 | B | 點右下駕駛模式 |
| 天體地圖、指定位置 | G、方向鍵、Enter | 點天體地圖，再點位置 |
| 停穩後看兩極 | Page Up / Page Down | 北極 / 南極 |
| 輔助駕駛停穩後繞行 | I / K 往北南，Z / X 往西東 | 地圖中的四個方向鍵 |
| 手動上限 | [ / ] 切換、拉動刻度或點速度 | − / ＋、拉動刻度或點速度選檔 |
| 手動加減速 | 按住 W / S | 長按加速或減速 |
| 慣性推進 | W / S 前後、Z / X 左右、I / K 上下 | 長按左下推進器按鍵 |
| 附近天體 | V 切換顯示，點藍色標記鎖定 | 點雷達圖示切換顯示，點標記鎖定 |
| 滾轉 | Q / E | 可用自駕校準航向 |
| 對準目標 | T | 點金色目標框 |
| 星圖、切換視角、感測 | M / C / R | 點星圖、相機、波形圖示 |
| 自動飛行、穿梭、煞車 | P / J / 空白鍵 | 下方三個控制鍵 |
| 聲音、指南、全螢幕 | N / H / F | 右上角工具列，依瀏覽器支援顯示 |

## 模擬尺度與範圍

- 完整目錄有太陽、八大行星、冥王星、460 顆天然衛星及 261,245 筆小天體（含穀神星、妊神星、鬩神星、鳥神星）。小天體涵蓋部分主帶、近地、特洛伊、半人馬、海王星外天體和週期彗星。小天體頁先列出精選目標，搜尋時先讀取約 2.4 MB 的名稱與編號索引，選定目標後才下載對應軌道資料。另有 12 個區域觀測航點。
- 內部以公里和秒計算，太陽中心為原點，使用雙精度位置，繪製前扣除飛船座標。星圖採壓縮投影與放大的圖標。飛行場景中的遠距辨識點、特效光暈及導航框不代表實際直徑。
- 1 AU = 149,597,870.7 km，1 c = 299,792.458 km/s，一儒略年為 365.25 天。定速飛完一光年需 1 儒略年，500 km/h 則約需 216 萬年。畫面內的速度相對於抵達天體或目前航行參照系。飛行時依實際幀間隔推進，分頁隱藏、開啟選單或嚴重卡頓會暫停或限制時間步長。
- 44 條 JPL Horizons 位置及速度序列涵蓋 2026-11-01 至 2028-01-01 TDB。依天體分別取樣，行星使用日距取樣，快速衛星最短每 30 分鐘取樣一次。以分段三次 Hermite 曲線插值，時間以 TT 近似 TDB。超出範圍會切換至 Astronomy Engine 或軌道根數模型。
- 其他衛星採 JPL 平均根數、軌道參照面與簡化進動。其他小天體採 SBDB 密切軌道的二體近似，未包含完整攝動，誤差可能隨時間增大。半徑使用平均值、資料庫直徑或絕對星等配合假定反照率估算。缺乏可用半徑及亮度資料時使用 1 km 代理，星圖中會註明。這是探索遊戲，不能用來規劃真實任務。
- 低速輔助與自駕使用 0.00980665 km/s² 的推力上限。高速指令啟用虛構場推進，推力預算隨速度檔提高。船體低於 40% 時可用推力降為 55%。慣性模式直接積分推力及已載入、有 GM 資料的天體點質量引力，扣除參照系原點的加速度。其他天體依既有星曆移動，沒有互相回饋，遠距航點的參照系亦有近似。
- 自駕對移動障礙額外檢查接下來最多 12 秒的等速交會。避障點跟隨障礙物，進場換到目的地參照系，補償相對漂移。到站由定位推進器保持高度，近飛會對準地平線。這是輔助導航模型，仍會有航段轉向、切換參照系與速度限制的近似。沒有完整多體重力積分、翻轉主引擎反推、著陸和艦內步行。
- 手動飛行使用艦首、主要艙段、引擎和艦橋等多個掃掠球測試接觸。撞擊受入射速度、方向和部位影響。星環按各艙段半徑、環層厚度、相對環冰速度與取樣密度估計接觸和損傷。土星主環採 [NASA 約 10 m 的典型厚度](https://science.nasa.gov/resource/wavy-shadows/)，其他環使用 24 m 示意值，沒有逐粒解算。航路避障涵蓋已載入天體，附近的候選小天體會在鎖定後加入飛行模型，航路沒有完整預取所有軌道分塊。小天體碰撞範圍和局部網格仍有差異。
- 木星、土星、天王星和海王星以扁球雲頂為觀測基準，太陽以光球為基準。深入超過模型範圍時會啟動保護轉向。大氣採簡化指數模型，氣流、阻力、熱負載、雲層和艙內音效為遊戲模擬。資料不可作為當下天氣或實際飛行依據。
- 感測器呈現太陽風、行星磁偶極場與抽樣天體分布，近似密度及日照依距離平方反比變化。光球、電漿、彗尾、星環粒子、塵埃與奧爾特雲均為示意。日球層邊界隨方向和時間變動。未逐一建模所有流星體、隕石、未發現天體或每個微粒。光速附近的視野變化是簡化效果。超光速、穿梭、耐熱護盾及艙內聲景屬科幻設計。

## 衛星尺寸與引力資料

460 顆衛星中，46 顆保留 [JPL 衛星參數表](https://ssd.jpl.nasa.gov/sats/phys_par/) 半徑。新增的 405 顆估算包含 7 顆由 JPL 三軸半徑算出等體積半徑，另 398 顆採 Scott S. Sheppard 彙整的直徑除以二，來源為 [木星](https://sites.google.com/carnegiescience.edu/sheppard/moons/jupitermoons)、[土星](https://sites.google.com/carnegiescience.edu/sheppard/moons/saturnmoons)、[天王星](https://sites.google.com/carnegiescience.edu/sheppard/moons/uranusmoons) 和 [海王星](https://sites.google.com/carnegiescience.edu/sheppard/moons/neptunemoons) 的衛星表。這些估值可能受反照率或取整影響，星圖分別列出來源。其餘 9 顆標示未確認，仍以 1 km 代理。有些估值也恰為 1 km，應依來源欄辨認。

- 使用 [JPL NAIF PCK 00011](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc) 的 34 組非球形軸長，統一繪製、測高與碰撞的參考橢球。三軸方向採簡化潮汐鎖定。碰撞按各艙段半徑擴充橢球三軸，局部地貌與姿態仍有誤差。
- 引力參數來自 [JPL NAIF GM DE440](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc)。使用單一天體的 GM，避免重複計入衛星。沒有資料的天體不施加引力。
- 來源快照取自 2026-12-21。建置直接使用 [physical.json](src/physical.json)。重新整理時，將四個衛星表網頁存為 `jupiter.html`、`saturn.html`、`uranus.html`、`neptune.html`，連同兩份原名 .tpc 核心放在同一資料夾。以 `node tools/physical.js <資料夾> <JPL衛星軌道表sat.html>` 產生檔案，檢查未匹配清單及來源差異後再建置。名稱別名以 [JPL 發現紀錄](https://ssd.jpl.nasa.gov/sats/discovery.html) 核對。

## 探索艦、地形與資料精度

- 探索艦按數十人規模設計。Blender 匯出艦體長 300 m、寬 140.40 m、高 74.74 m。艦橋網格的外包尺寸為 24 × 8.62 × 22.08 m（寬、高、深，含外部結構）。兩套模型都用公尺製作，進入飛行場景時換算為公里，與天體共用攝影機、光學變焦和深度緩衝。外觀視角縮小可將攝影機拉遠。
- [NASA CGI Moon Kit / LRO LOLA](https://science.nasa.gov/svs/cgi-moon-kit/) 的 `ldem_16_uint.tif` 以 1737.4 km 為基準，[轉檔程式](tools/lunar.py) 將相鄰 2 × 2 測點平均，轉成 `lola.bin`。
- [NASA Earth Observatory Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/) 的 `gebco_08_rev_elev_5400x2700.tif` 以 0–6400 m 表示陸地高程。[轉檔程式](tools/earth.py) 重採樣後以 gzip 儲存為 `earth-dem.bin`。海平面下方與超過原圖上限的地形沒有還原。
- 火星採 [NASA PDS MGS MOLA MEGDR](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html) 的全球半徑資料，含無測點區的插值。用 `node tools/mars.js megr90n000eb.img` 讀取每度 16 格的大端序有號資料和 3,396,000 m 偏移量，將經度起點移至 180°，平均 2 × 2 格後以相對 3,389.5 km 平均半徑的徑向差儲存為 `mola.bin`。這個量包含扁率影響，與相對火星等位面的地形高度不同。
- 火星兩處區域的陰影和配色取自同一資料集的每度 128 格半徑圖。只在接近時載入。以 `node tools/mars-detail.js <資料夾>` 從 `megr44n180hb.img` 和 `megr00n270hb.img` 重新轉出，僅此離線轉檔需安裝 sharp 0.34.5。局部坡度著色經過對比增強，不會提高碰撞網格解析度。
- 三個全球網格皆為 2880 × 1440，每格 0.125°，高程單位 100 m。低空網格、導航高度和碰撞使用相同來源。渲染三角形和雙線性取樣仍會有差異，細粒表面為程序細節。其餘天體尚未套用實測高程。氣體與電漿模型參考 [NASA 地球大氣](https://science.nasa.gov/earth/earth-atmosphere/earths-atmosphere-a-multi-layered-cake/)、[氣體巨行星](https://science.nasa.gov/resource/gas-giant-interiors-2003/) 和 [太陽](https://science.nasa.gov/sun/facts/)。
- [回歸測試與已知限制](TESTING.md) 記錄本次驗證範圍。

新版 Blender 模型在船尾加入有深度的雙引擎噴嘴、環形護罩和分片外殼。艦橋增設弧形玻璃、白色窗柱、連續窗眉和儀器遮光罩。雨滴著色器以玻璃模型座標定位。玻璃反光為簡化高光，沒有追蹤整個艦橋的鏡像。

## 模型、影像與工具

- 飛船、駕駛艙、球體、星環截面及六種不規則小天體網格由 [Blender 腳本](tools/ship.py) 建立，已匯出 GLB。渲染使用 [Three.js](https://threejs.org/)，航行與大氣使用自訂著色器。Web Audio 即時合成配樂、推進器與操作聲響。
- [Solar System Scope / INOVE](https://www.solarsystemscope.com/textures/) 的太陽、八大行星、地球夜景及雲層、月球、銀河與土星環貼圖採 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。本專案縮放、轉成 WebP，並在渲染時套用光照與色調。合成貼圖含視覺補繪，非即時氣象。
- [NASA Visualization Technology Applications and Development](https://science.nasa.gov/3d-resources/) 公開模型的表面圖包括 [冥王星](https://science.nasa.gov/resource/pluto-3d-model/)、[穀神星](https://science.nasa.gov/resource/ceres-3d-model/)、灶神星、冥衛一、[木衛二](https://science.nasa.gov/resource/europa-3d-model/)及其他伽利略衛星、土星衛星、天王星衛星與海衛一。取用模型中的彩色圖並縮放轉檔。其餘小天體使用程序材質。NASA 及 JPL 未參與或背書本遊戲。
- 資料取自 [JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html)、[Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html)、[衛星軌道](https://ssd.jpl.nasa.gov/sats/elem/)、[衛星參數](https://ssd.jpl.nasa.gov/sats/phys_par/)、[行星參數](https://ssd.jpl.nasa.gov/planets/phys_par.html) 與 [Astronomy Engine](https://github.com/cosinekitty/astronomy)。[奧爾特雲介紹](https://science.nasa.gov/solar-system/oort-cloud/facts/)。
- Rajdhani、Space Grotesk 及 IBM Plex Mono 來自 Fontsource。字型 OFL 及 Three.js、Astronomy Engine 的 MIT 授權文字隨附於 [assets](site/assets/)。

## 本機執行與開發

`site/` 已包含完整靜態遊戲，請用 HTTP 伺服器開啟。例如在專案根目錄執行 `python -m http.server 8080 --directory site`，然後開啟 `http://localhost:8080/`。

使用 Node.js 22 或更新版本執行 `npm ci`、`npm test`、`npm run build`。以 Blender 5.2 執行 `blender -b --factory-startup -t 4 -P tools/ship.py` 可重新產生網格。若只匯出艦體與艦橋，請在指令後附加 `-- --ship-only`。天體資料已打包，日常建置不需要連線至 JPL。更新資料時可參考 [Horizons 取樣程式](tools/horizons.py) 與 [目錄轉換程式](tools/catalog.py)。完成目錄轉換後用 `node tools/index.js` 重建搜尋索引和軌道範圍表，再執行 `npm run build` 更新主程式與背景搜尋程式。

推送至 `main` 後，GitHub Actions 只發布 `site/`。
