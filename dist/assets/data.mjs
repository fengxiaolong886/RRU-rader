import { launchSources, productLaunches, launchedProducts } from './launches.mjs';
import { inventoryProducts, inventorySources } from './catalog.mjs';

export const snapshot = '2026-11-22';
export const catalogSnapshot = '2026-11-23';

export const sources = {
  ...inventorySources,
  ...launchSources,
  ericsson: ['爱立信远端射频产品型录', 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/remote-radio', '厂商型录'],
  e4890: ['Nemko REP025416 · 测试报告', 'https://device.report/m/90d3ed1bd575e0c0b1e244f6a048ad12a04fbd4d4c697d4a001ef71ad600faf2.pdf#page=9', '认证测试报告'],
  e4890fcc: ['美国 FCC · Radio 4890HP 变更授权', 'https://apps.fcc.gov/oetcf/tcb/reports/Tcb731GrantForm.cfm?RequestTimeout=500&application_id=F9Z5uPvP4QVfQY0OWQketQ%3D%3D&fcc_id=TA8AKRC161983-3&mode=COPY&tcb_code=', '监管认证'],
  e4438: ['爱立信 Radio 4438 产品页', 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/remote-radio/radio-4438', '厂商型录'],
  e4438fcc: ['美国 FCC · Radio 4438 设备授权', 'https://apps.fcc.gov/oetcf/tcb/reports/Tcb731GrantForm.cfm?RequestTimeout=500&application_id=hMnZMmqeI3AGdXv8dEo%2Fkg%3D%3D&fcc_id=TA8AKRC163007&mode=COPY&tcb_code=', '监管认证'],
  e4471: ['爱立信 4471 产品介绍', 'https://www.ericsson.com/en/ran/accelerate-5g-everywhere', '厂商型录'],
  e4488: ['爱立信 Radio 4488 产品页', 'https://www.ericsson.com/en/portfolio/networks/ericsson-radio-system/radio/macro/remote-radio/radio-4488', '厂商型录'],
  e2026: ['爱立信 2026 年射频产品公告', 'https://www.ericsson.com/en/press-releases/2026/2/ericsson-launches-ai-ready-radios-antennas-and-ai-ran-software-to-power-future-networks', '厂商公告'],
  london: ['VodafoneThree 商用部署公告', 'https://www.vodafonethree.com/rollout-ericsson-ai-ready-massive-mimo-radio-london/', '运营商公告'],
  h5513: ['玻利维亚 ATT 型式批准', 'https://api.att.gob.bo/numequip/uploads/ATT-DTLTIC-RA-H-TL%20LP%20738_2024.PDF', '监管认证'],
  h5513spec: ['华为 RRU5513w Description · Issue 11', 'https://www.scribd.com/document/818084778/RRU5513w-Description', '厂商原文镜像'],
  h5513hw: ['华为 RRU5513w 等硬件说明 · Issue 13', 'https://dorfatrade.com/wp-content/uploads/Huawei-RRU5502-RRU5502n-Rru5513-RRU5513w-Hardware-Description-2022-Dorfatrade.com_.pdf#page=14', '厂商原文镜像'],
  huawei: ['华为 5G 系列产品公告', 'https://www.huawei.com/en/news/2021/6/5g-industry-unique-all-band-all-scenario-2021', '厂商公告'],
  zte: ['中兴 UniSite+ 西班牙项目案例', 'https://www.zte.com.cn/global/about/magazine/zte-technologies/2022/1-en/success-stories/1.html', '厂商案例'],
  zte2026: ['中兴超宽频射频技术文章', 'https://www.zte.com.cn/global/about/magazine/zte-technologies/2026/special-topic--5g--radio-innovations-/special-topic--5g--radio-innovations-/technical-evolution-of-ultra-broadband-radio-for-5g-and-5g-advan.html', '厂商文章'],
  nokia: ['诺基亚 AirScale 宏站远端射频头', 'https://www.nokia.com/radio-access/macro-radios/', '厂商型录'],
  doksuri: ['诺基亚 Doksuri 发布公告', 'https://www.nokia.com/newsroom/nokia-expands-network-portfolio-for-premium-performance-in-the-ai-ran-era-mwc26/', '厂商公告'],
  habrok: ['诺基亚 Habrok Massive MIMO 型录', 'https://www.nokia.com/radio-access/macro-radios/massive-mimo/', '厂商型录'],
  live: ['诺基亚 T-Mobile 现网试验文章', 'https://www.nokia.com/blog/from-the-lab-to-the-live-network-nokia-t-mobile-and-nvidia-complete-worlds-first-ai-ran-call/', '厂商文章'],
  samsung: ['三星 Networks 射频产品组合', 'https://www.samsung.com/global/business/networks/products/radio-access/radio/', '厂商型录'],
  verizon: ['三星与 Verizon 互通测试公告', 'https://news.samsung.com/global/samsung-verizon-and-keysight-advance-commercial-open-ran-with-extensive-conformance-and-interoperability-testing', '厂商公告'],
  rakutenMic: ['日本 MIC · 44R21 认证档案', 'https://fccid.io/giteki/003-250311', '监管认证镜像'],
  rakuten: ['1Finity 与 Rakuten Mobile 部署公告', 'https://www.1finity.com/newsroom/announcement/1Finity-announces-commercial-deployment-of-Open-RAN-5G-radios-in-Rakuten-Mobile-network-in-Japan', '厂商公告'],
  mavenir: ['Mavenir OpenBeam 方案资料', 'https://www.mavenir.com/wp-content/uploads/2024/06/Technologies-from-mavenir-and-intel-accelerate-open-ran-benefits.pdf', '厂商资料'],
  oran: ['O-RAN ALLIANCE 测试与认证', 'https://www.o-ran.org/testing-integration', '行业组织'],
};

export const companies = [
  { id:'ericsson', name:'爱立信', en:'Ericsson', mark:'E', color:'blue', region:'瑞典', source:'ericsson', focus:['宏站 RRU', '多频合一', 'Massive MIMO'], summary:'Radio System 涵盖远端射频设备与有源天线。样本重点追踪三频合一、上行接收和商用部署。' },
  { id:'huawei', name:'华为', en:'Huawei', mark:'H', color:'red', region:'中国', source:'huawei', focus:['宏站 RRU', 'BladeRRU', 'AAU'], summary:'公开产品包括 BladeRRU、BladeAAU 和独立远端射频单元。型式批准资料可用于逐地区核对具体型号。' },
  { id:'nokia', name:'诺基亚', en:'Nokia', mark:'N', color:'violet', region:'芬兰', source:'nokia', focus:['AirScale', 'Doksuri', 'Habrok'], summary:'AirScale 射频设备覆盖 FDD、TDD 宏站远端射频头及 Habrok Massive MIMO 产品。' },
  { id:'zte', name:'中兴通讯', en:'ZTE', mark:'Z', color:'cyan', region:'中国', source:'zte2026', focus:['UBR', '多频合一', '多扇区'], summary:'UBR 超宽频射频方案包括多频和多扇区集成，公开项目可关联具体机型、频段组合及运营商。' },
  { id:'samsung', name:'三星网络', en:'Samsung Networks', mark:'S', color:'blue', region:'韩国', source:'samsung', focus:['Open RAN', '双频', 'Massive MIMO'], summary:'射频组合覆盖多频及 Massive MIMO，曾披露面向 Verizon 的 O-RAN 一致性和互操作测试。' },
  { id:'1finity', name:'1Finity', en:'Fujitsu group', mark:'1', color:'green', region:'日本', source:'rakuten', focus:['Open RAN', '宏站 RRU', '商用部署'], summary:'富士通集团网络业务公司。样本跟踪公开 Open RAN 射频设备与 Rakuten Mobile 部署。' },
  { id:'mavenir', name:'Mavenir', en:'Mavenir', mark:'M', color:'amber', region:'美国', source:'mavenir', focus:['OpenBeam', 'O-RU', 'Open vRAN'], summary:'公开方案包括 OpenBeam 射频设备及 Open vRAN。产品库收录公开型号、区域认证以及项目使用的配置。' },
];

const spec = (value, source, basis = '', page = null) => ({ value, source, basis, page });

const originalProducts = [
  { id:'4890hp', company:'ericsson', name:'Radio 4890HP', variant:'48B2/B25 48B66 M01', scope:'具体变体', kind:'宏站 RRU', equipment:'remote', bands:['B2','B25','B66'], aliases:['KRC 161 983/31','TA8AKRC161983-3','287AB-AS1619833','PCS','AWS'], source:'e4890', specs:{
    bands:spec('B2/B25 + B66','e4890','',7),
    mode:spec('FDD','e4890','',7),
    channels:spec('每频段 4T8R','e4890','按频段统计发射与接收链路',9),
    ports:spec('8 个 RF 端口','e4890','A–D 发射 B2/B25，E–H 发射 B66。两频段均可用 8 端口接收',9),
    power:spec('每发射端口标称 60 W','e4890','报告标称值。LTE 5 MHz 单载波在表中最高 40 W',7),
    concurrentPower:spec('480 W（8 × 60 W）','e4890','实验室报告的双频整机射频上限',8),
    carrierPower:spec('例如同一端口 2 × 30 W','e4890','报告列同频段每端口的多载波标称分配',7),
    bandwidth:spec('下行 / 上行：PCS 65 / 65 MHz，AWS 90 / 70 MHz','e4890','报告 §3.1 的 RF BW / IBW 栏',7),
    carrierBandwidth:spec('LTE 5/10/15/20 MHz，NR 5/10/15/20/25/30/40 MHz','e4890','设备测试报告列单载波带宽',7),
    weight:spec('约 30.5 kg','e4890','报告整机重量',9),
    size:spec('384 × 444 × 174 mm','e4890','不含突出件。含突出件为 398 × 523 × 179 mm',9),
    mounting:spec('抱杆、壁挂或导轨，竖直安装','e4890','报告设备说明',9),
    cooling:spec('自然对流，可选强制风冷','e4890','报告设备说明',9),
    dc:spec('−48 V DC（−36 至 −58.5 V DC）','e4890','报告标称输入及电压范围',7),
    front:spec('2 路光口 CPRI，2.5–25 Gbit/s','e4890','报告设备规格',7),
    cert:spec('FCC TA8AKRC161983-3','e4890fcc','2024 年变更授权。加拿大 ISED 编号 287AB-AS1619833 见测试报告')
  } },
  { id:'5513w', company:'huawei', name:'RRU5513w', variant:'AWS + PCS', scope:'具体变体', kind:'宏站 RRU', bands:['B2','n2','B66','n66'], aliases:['PCS','AWS','ATT-DTLTIC-RA-H-TL LP 738/2024'], source:'h5513', specs:{
    bands:spec('B2/n2 + B66/n66','h5513','',3),
    mode:spec('FDD','h5513','',3),
    channels:spec('每频段 4T4R','h5513spec','按频段统计发射与接收链路'),
    ports:spec('4 个 4.3-10 母头 TX/RX 端口','h5513hw','硬件说明表 1-1。AWS 与 PCS 共用四路',14),
    power:spec('每频段最高 4 × 100 W','h5513','玻利维亚型式批准表列各频段最大输出',3),
    concurrentPower:spec('400 W（4 × 100 W）','h5513spec','厂商规格列双频共用上限。可配置值随载波组合变化 · 表 2-3'),
    powerShare:spec('AWS 与 PCS 每通道共享 100 W','h5513spec','每路两频段合计上限。如 AWS 占 50 W，PCS 最多 50 W · 表 2-3'),
    bandwidth:spec('IBW：PCS 60 MHz，AWS 70 MHz，双频合计 ≤105 MHz','h5513spec','射频瞬时带宽 · 表 2-1'),
    weight:spec('25 kg','h5513spec','不含安装套件 · 表 2-16'),
    size:spec('480 × 356 × 140 mm（高 × 宽 × 深）','h5513spec','机身尺寸 · 表 2-16'),
    mounting:spec('可布置在天线附近，支持与其他 RRU 组合安装','h5513spec','厂商设备说明 §1、§2.2'),
    dc:spec('−48 V DC（−36 至 −57 V DC）','h5513spec','厂商标称输入及电压范围 · 表 2-15'),
    front:spec('2 路 CPRI，1.25 / 2.5 / 4.9 / 9.8 Gbit/s','h5513spec','厂商设备规格 · 表 2-21'),
    cert:spec('ATT LP 738/2024（修改 488/2024）','h5513','玻利维亚型式批准。适用当地频段范围',3)
  } },
  { id:'4438', company:'ericsson', name:'Radio 4438', variant:'B2/B25 B66', scope:'具体变体', kind:'宏站 RRU', bands:['B2','B25','B66'], aliases:['TA8AKRC163007','PCS','AWS'], source:'e4438', specs:{
    bands:spec('B2/B25 + B66','e4438'),
    mode:spec('FDD','e4438'),
    power:spec('PCS 最高 41.80 W，AWS 最高 42.66 W','e4438fcc','FCC 授权表中各频段最高平均传导输出'),
    carrierBandwidth:spec('LTE 5/10/15/20 MHz，NR 5/10/15/20/25/30/35/40 MHz','e4438fcc','FCC 授权载波带宽。另列 NB-IoT SA 400 kHz'),
    mounting:spec('适用于街边杆装与小型站点，可配套安装天线','e4438','厂商型号页的模块化安装方案'),
    cooling:spec('被动散热','e4438','厂商型号页'),
    front:spec('支持模块化前传配置','e4438','厂商型号页仅说明部署方式'),
    cert:spec('FCC TA8AKRC163007','e4438fcc','美国设备授权，47 CFR Parts 24E / 27')
  } },
  { id:'4471', company:'ericsson', name:'Radio 4471', variant:'单频产品系列', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:[], source:'e4471', specs:{ channels:spec('4T4R','e4471'), weight:spec('10 kg','e4471','厂商型录') } },
  { id:'4464', company:'ericsson', name:'Radio 4464', variant:'三频远端射频', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:[], source:'ericsson', specs:{ mode:spec('FDD','ericsson'), channels:spec('4T4R','ericsson'), power:spec('最高 720 W','ericsson','产品型录最高值') } },
  { id:'4488', company:'ericsson', name:'Radio 4488', variant:'高功率三频远端射频', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:[], source:'e4488', specs:{ mode:spec('FDD','e4488'), channels:spec('4T4R','e4488') } },
  { id:'3266', company:'ericsson', name:'AIR 3266', variant:'伦敦商用设备', scope:'公告型号', kind:'AAU / Massive MIMO', bands:[], aliases:['VodafoneThree'], source:'london', specs:{} },
  { id:'blade', company:'huawei', name:'BladeRRU Pro', variant:'三低频 / 三中频产品组合', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:[], source:'huawei', specs:{ mode:spec('FDD','huawei') } },
  { id:'r8894e', company:'zte', name:'R8894E M1821', variant:'1.8 + 2.1 GHz', scope:'具体变体', kind:'宏站 RRU', bands:[], aliases:['UBR'], source:'zte', specs:{ bands:spec('1.8 + 2.1 GHz','zte'), mode:spec('FDD','zte'), channels:spec('4T4R','zte') } },
  { id:'r9222', company:'zte', name:'R9222 M728090', variant:'700 + 800 + 900 MHz', scope:'具体变体', kind:'宏站 RRU', bands:[], aliases:['UBR'], source:'zte', specs:{ bands:spec('700 + 800 + 900 MHz','zte'), mode:spec('FDD','zte'), channels:spec('2T4R','zte') } },
  { id:'doksuri', company:'nokia', name:'AirScale Doksuri', variant:'新一代宏站射频头', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:['RRH'], source:'nokia', specs:{ mode:spec('FDD','nokia') } },
  { id:'osprey', company:'nokia', name:'AirScale Osprey 8', variant:'宏站射频头', scope:'产品系列', kind:'宏站 RRU', bands:[], aliases:['RRH'], source:'nokia', specs:{ mode:spec('TDD','nokia') } },
  { id:'habrok', company:'nokia', name:'AirScale Habrok', variant:'32TRX / 64TRX 产品组合', scope:'产品系列', kind:'AAU / Massive MIMO', bands:[], aliases:[], source:'habrok', specs:{ channels:spec('32TRX / 64TRX','habrok','产品系列配置') } },
  { id:'samsung-64', company:'samsung', name:'C-Band 64T64R', variant:'Verizon 互通测试所列设备', scope:'公开配置', kind:'AAU / Massive MIMO', bands:[], aliases:['O-RAN','Cat-B'], source:'verizon', specs:{ bands:spec('C-Band','verizon'), channels:spec('64T64R','verizon'), front:spec('O-RAN Cat-B · 互通测试','verizon','厂商公告') } },
  { id:'44r21', company:'1finity', name:'44R21', variant:'Rakuten Mobile 部署型号', scope:'公告型号', kind:'宏站 RRU', bands:[], aliases:['Open RAN','Rakuten Symphony','Fujitsu','富士通'], source:'rakuten', specs:{ bands:spec('3.7 GHz','rakuten'), front:spec('与 Rakuten Symphony vCU/DU 集成','rakuten','部署公告'), cert:spec('日本 MIC 003-250311','rakutenMic','对应日本认证型号') } },
  { id:'openbeam', company:'mavenir', name:'OpenBeam Remote RU', variant:'宏站、微站及 Massive MIMO 产品组合', scope:'产品系列', kind:'宏站 RRU', equipment:'unknown', bands:[], aliases:['Open RAN','O-RU'], source:'mavenir', specs:{} },
];

export const products = [...originalProducts, ...inventoryProducts, ...launchedProducts].map(product => {
  const release = productLaunches[product.id];
  return release ? { ...product, specs: { ...product.specs, release } } : product;
});

export const fields = [
  {id:'release', label:'发布时间'},
  {id:'bands', label:'频段组合'}, {id:'mode', label:'双工模式'}, {id:'channels', label:'收发通道'},
  {id:'ports', label:'物理射频端口'}, {id:'power', label:'射频输出功率'}, {id:'concurrentPower', label:'双频并发输出'},
  {id:'powerShare', label:'跨频段功率共享'}, {id:'carrierPower', label:'单端口多载波功率'},
  {id:'bandwidth', label:'射频瞬时带宽（IBW）'}, {id:'carrierBandwidth', label:'载波带宽'}, {id:'weight', label:'重量'},
  {id:'size', label:'尺寸'}, {id:'mounting', label:'安装方式'}, {id:'cooling', label:'散热'}, {id:'dc', label:'直流供电'},
  {id:'front', label:'前传与互通'}, {id:'cert', label:'认证与测试'},
];

export const stages = {
  deploy:['商用部署','green','tower'], launch:['产品发布','blue','box'], test:['试点与互通','violet','activity'],
  cert:['监管认证','amber','shield'], tech:['技术披露','cyan','file'], official:['其他官网动态','blue','file'],
};

export const events = [
  { id:'london', company:'ericsson', date:'2026-11-04', occurred:'2026 年 10 月首站开通', region:'英国', stage:'deploy', model:'3266', title:'VodafoneThree 在伦敦部署爱立信 AIR 3266', summary:'运营商确认首站已于 10 月开通。AIR 3266 是带专用神经网络加速器的新一代 Massive MIMO 射频设备。', insight:'把设备商的产品发布与运营商的现网开通对应起来。持续关注后续站点范围。', source:'london', related:['AIR 3266','Massive MIMO'] },
  { id:'nokia-live', company:'nokia', date:'2026-10-21', region:'美国', stage:'test', equipment:'unknown', title:'诺基亚与 T-Mobile 完成 AI-RAN 现网通话测试', summary:'在美国 Bellevue 的现网站点，使用诺基亚 Massive MIMO 射频、anyRAN 软件与 NVIDIA 平台完成通话。', insight:'测试发生在商用网络环境，阶段仍是现网验证。原文未列射频单元的具体型号。', source:'live', related:['AI-RAN','现网测试'] },
  { id:'zte-ubr', company:'zte', date:'2026-09-24', region:'全球', stage:'tech', equipment:'remote', title:'中兴披露 5 频、6 频 UBR 与多扇区功率共享方案', summary:'厂商技术文章介绍外接天线的 4TR 多频设备和 12T 三扇区方案。', insight:'继续核对每个硬件变体在哪些频段和负载条件下可共享功率。', source:'zte2026', related:['UBR','多频合一'] },
  { id:'rakuten', company:'1finity', date:'2026-07-13', occurred:'2026 年 5 月完成本批部署', region:'日本', stage:'deploy', model:'44r21', title:'1Finity 44R21 落地 Rakuten Mobile 商用网络', summary:'这批紧凑型 3.7 GHz 射频设备用于日本商业网络扩容，并与 Rakuten Symphony vCU/DU 集成。', insight:'项目同时给出了设备型号和互通对端，便于把部署证据关联到具体产品。', source:'rakuten', related:['44R21','3.7 GHz','Open RAN'] },
  { id:'4438-fcc', company:'ericsson', date:'2026-06-19', region:'美国', stage:'cert', model:'4438', title:'爱立信 Radio 4438 获美国 FCC 设备授权', summary:'FCC 授权 TA8AKRC163007，覆盖 PCS 与 AWS 的 LTE、NR，并列出 NB-IoT SA。LTE 和 NR 覆盖单载波与多载波工作。', insight:'授权表的功率为最高平均传导输出，具体数值随频段和发射类别变化。', source:'e4438fcc', related:['Radio 4438','B25','B66','FCC'] },
  { id:'doksuri', company:'nokia', date:'2026-03-01', region:'全球', stage:'launch', model:'doksuri', title:'诺基亚发布 AirScale Doksuri 宏站射频头', summary:'Doksuri 延伸 AirScale 的 FDD 远端射频产品线，以新一代 SoC、能效和安装效率为主要卖点。', insight:'产品系列已发布。后续可按具体变体补齐频段、额定功率及测试条件。', source:'doksuri', related:['Doksuri','宏站 RRU'] },
  { id:'ericsson-2026', company:'ericsson', date:'2026-02-17', region:'全球', stage:'launch', model:'4464', also:['4488'], title:'爱立信推出 Radio 4464、4488 等三频射频产品', summary:'厂商发布高功率三频设备，并扩充八接收分支的射频组合。', insight:'三频合一和多路接收分别支撑站点整合与上行能力，要在型号层核对。', source:'e2026', related:['Radio 4464','Radio 4488'] },
  { id:'5513w-att', company:'huawei', date:'2024-10-09', region:'玻利维亚', stage:'cert', model:'5513w', title:'华为 RRU5513w 获玻利维亚 PCS/AWS 型式批准', summary:'监管文件列出 PCS B2/n2 与 AWS B66/n66，并注明当地允许的频率范围。时间为批准文件生效日期。', insight:'此文件可用于核对本地获批频段和最大功率。同类变体仍按各地区批准资料记录。', source:'h5513', related:['RRU5513w','B2','B66'] },
  { id:'4890hp-fcc', company:'ericsson', date:'2024-02-16', region:'美国', stage:'cert', model:'4890hp', bandScope:'event', bands:['B2','B4'], title:'爱立信 Radio 4890HP FCC 授权增加 WCDMA', summary:'FCC 批准 TA8AKRC161983-3 的二类变更，将 Band 2 和 Band 4 的 WCDMA 纳入授权。', insight:'变更授权注明每频段、每天线端口的传导功率，测试报告另列整机上限。', source:'e4890fcc', related:['Radio 4890HP','WCDMA','FCC'] },
  { id:'samsung-iot', company:'samsung', date:'2024-02-13', region:'美国', stage:'test', model:'samsung-64', title:'三星公布与 Verizon 的 O-RAN 互通测试', summary:'测试涉及 Cat-A 4T4R 和 Cat-B C-Band 64T64R 等射频设备，并由 Keysight 参与。', insight:'互通结论绑定所测试的设备配置和场景。', source:'verizon', related:['Open RAN','64T64R'] },
];

export const topics = [
  { name:'多频合一', summary:'追踪多频射频设备从产品发布到具体项目的公开证据。', events:['zte-ubr','4438-fcc','ericsson-2026','5513w-att','4890hp-fcc'] },
  { name:'Open RAN', summary:'查看有明确射频配置或对端信息的互通及部署。', events:['rakuten','samsung-iot'] },
  { name:'Massive MIMO', summary:'记录设备进入现网试点及商用的不同阶段。', events:['london','nokia-live','samsung-iot'] },
];
