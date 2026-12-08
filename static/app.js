
(function(){
'use strict';
/* ================= 工具 ================= */
const $=s=>document.querySelector(s);
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const P=s=>{const a=s.split('-').map(Number);return{y:a[0],m:a[1],d:a[2]}};
const F=(y,m,d)=>String(y).padStart(4,'0')+'-'+pad(m)+'-'+pad(d);
const utc=(y,m,d)=>{const x=new Date(0);x.setUTCFullYear(y,m,d);return x.getTime()};
const dim=(y,m)=>new Date(utc(y,m,0)).getUTCDate();
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const p=P(s);return p.y>=1970&&p.y<=2200&&p.m>=1&&p.m<=12&&p.d>=1&&p.d<=dim(p.y,p.m)}
function addDays(s,k){const p=P(s);const x=new Date(utc(p.y,p.m-1,p.d)+k*864e5);return F(x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate())}
/* 月份加法：锚定原始日（anchor），月底与闰年自动取当月最后一天 */
function addMonths(s,k,anchor){const p=P(s);const t=p.y*12+(p.m-1)+k;const y=Math.floor(t/12),m=t%12+1;return F(y,m,Math.min(anchor||p.d,dim(y,m)))}
function addPeriod(s,c,anchor){switch(c.unit){case'day':return addDays(s,c.n);case'week':return addDays(s,7*c.n);case'month':return addMonths(s,c.n,anchor);case'year':return addMonths(s,12*c.n,anchor)}return s}
function bj(){const x=new Date(Date.now()+8*36e5);return{date:F(x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate()),h:x.getUTCHours(),t:F(x.getUTCFullYear(),x.getUTCMonth()+1,x.getUTCDate())+' '+pad(x.getUTCHours())+':'+pad(x.getUTCMinutes())}}
const today=()=>serverDay || bj().date;
function diff(a,b){const A=P(a),B=P(b);return Math.round((utc(B.y,B.m-1,B.d)-utc(A.y,A.m-1,A.d))/864e5)}
const WD='日一二三四五六';
function dlabel(s){if(!s)return'—';const p=P(s);return p.y+'年'+p.m+'月'+p.d+'日 周'+WD[new Date(utc(p.y,p.m-1,p.d)).getUTCDay()]}
function money(a,cur){try{return new Intl.NumberFormat('zh-CN',{style:'currency',currency:cur,currencyDisplay:'code'}).format(a)}catch(e){return cur+' '+Number(a).toFixed(2)}}

/* ================= 常量 ================= */
const CH={'':'未设置',bank:'银行卡',alipay:'支付宝',wechat:'微信支付',paypal:'PayPal',applepay:'Apple Pay',googlepay:'Google Pay',balance:'账户余额',transfer:'转账',custom:'自定义'};
const TYPES={rec:'周期订阅',trial:'试用',once:'一次性',life:'永久/买断'};
const FACES={
  "ink":{"slug":"ink","texture":"grid","label":"墨绿","layout":"a","plate":"none"},
  "sunset":{"slug":"sunset","texture":"wave","label":"晚霞","layout":"a","plate":"none"},
  "ocean":{"slug":"ocean","texture":"arc","label":"深海","layout":"a","plate":"none"},
  "sand":{"slug":"sand","texture":"dot","label":"砂岩","layout":"a","plate":"none"},
  "net-visa":{"slug":"visa","label":"Visa","aliases":["维萨","威士"],"texture":"band","layout":"a","plate":"light"},
  "net-mastercard":{"slug":"mastercard","label":"万事达 Mastercard","aliases":["万事达卡","Master Card","MC"],"texture":"orbit","layout":"a","plate":"none"},
  "net-amex":{"slug":"amex","label":"运通 American Express","aliases":["美国运通","AmEx","AE"],"texture":"grid","layout":"a","plate":"self"},
  "net-jcb":{"slug":"jcb","label":"JCB","aliases":["日本信用卡","日本国际信用卡","JCB卡"],"texture":"none","layout":"c","plate":"light"},
  "net-unionpay":{"slug":"unionpay","label":"银联 UnionPay","aliases":["中国银联","CUP","China UnionPay","Union Pay"],"texture":"band","layout":"b","plate":"none"},
  "net-discover":{"slug":"discover","label":"Discover","aliases":["发现卡","发现","Discover Network"],"texture":"arc","layout":"a","plate":"none"},
  "net-diners":{"slug":"diners","label":"大来 Diners Club","aliases":["大来卡","Diners Club International","Diners"],"texture":"arc","layout":"b","plate":"light"},
  "net-maestro":{"slug":"maestro","label":"Maestro","aliases":["麦斯卓","万事顺","Mastercard Maestro"],"texture":"dot","layout":"a","plate":"none"},
  "net-rupay":{"slug":"rupay","label":"RuPay","aliases":["印度卡","印度国家支付公司","NPCI"],"texture":"wave","layout":"a","plate":"self"},
  "net-mir":{"slug":"mir","label":"Mir","aliases":["米尔","俄罗斯米尔卡","Мир","МИР","NSPK"],"texture":"split","layout":"b","plate":"light"},
  "net-elo":{"slug":"elo","label":"Elo","aliases":["巴西 ELO","巴西卡"],"texture":"dot","layout":"a","plate":"self"},
  "net-cb":{"slug":"cb","label":"CB Cartes Bancaires","aliases":["法国银行卡","法国CB","Cartes Bancaires","Carte Bancaire"],"texture":"grid","layout":"b","plate":"self"},
  "net-interac":{"slug":"interac","label":"Interac","aliases":["加拿大借记卡","Interac Debit"],"texture":"split","layout":"a","plate":"self"},
  "net-dankort":{"slug":"dankort","label":"Dankort","aliases":["丹麦卡","丹麦借记卡"],"texture":"dot","layout":"a","plate":"self"},
  "net-bancontact":{"slug":"bancontact","label":"Bancontact","aliases":["比利时借记卡","Mister Cash","Bancontact Mister Cash"],"texture":"band","layout":"a","plate":"self"},
  "net-hipercard":{"slug":"hipercard","label":"Hipercard","aliases":["巴西卡","巴西 Hipercard"],"texture":"wave","layout":"b","plate":"self"},
  "net-verve":{"slug":"verve","label":"Verve","aliases":["尼日利亚卡","非洲 Verve","Interswitch"],"texture":"orbit","layout":"b","plate":"self"}
};
Object.assign(FACES,{"bank-boc-w020180122571439006812":{"label":"美好生活家庭信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020180126396683978024":{"label":"唯品会蝴蝶信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020171024804082647779":{"label":"中银长城中国移动信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020150310400060139781":{"label":"长城世界信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020160810725723618856":{"label":"中银东航联名信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020200408621596403098":{"label":"全币种国际芯片卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020160629689829900582":{"label":"中银都市缤纷白金信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w0202008032195393510000":{"label":"卓隽留学信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-boc-w020140128364375687570":{"label":"凤凰知音国航中银信用卡","bank":"中国银行","aliases":["中行 BOC Bank of China"]},"bank-citic-40":{"label":"颜·标准白金信用卡","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-ibaijin":{"label":"i白金信用卡","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-wanhao":{"label":"万豪旅享家®精逸白金卡","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-44":{"label":"颜卡马到成功银联i白金卡","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-21":{"label":"悦卡（金卡）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-yueka":{"label":"悦卡（白金卡）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-yan-jl":{"label":"颜卡-开运锦鲤","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-iche2":{"label":"i车Pro银联i白金信用卡","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-42":{"label":"VISA逍遥卡（白金卡）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-guohangxiecheng":{"label":"国航携程联名卡（金卡）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-shaonian":{"label":"VISA逍遥白金信用卡（少年行版）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-citic-38":{"label":"南航明珠信用卡（金卡）","bank":"中信银行","aliases":["中信 CITIC"]},"bank-pingan-yxbjk-qcb":{"label":"悦享白七彩版","bank":"平安银行","aliases":["平安 Ping An PAB"]},"bank-pingan-hczjk":{"label":"好车主金卡标准版","bank":"平安银行","aliases":["平安 Ping An PAB"]},"bank-pingan-yxbjk-plus":{"label":"悦享白金卡PLUS版","bank":"平安银行","aliases":["平安 Ping An PAB"]},"bank-hsbc-premier-credit":{"label":"卓越理财 Premier","bank":"汇丰银行","aliases":["汇丰 滙豐 HSBC Hong Kong"]},"bank-hsbc-red-credit":{"label":"Red 信用卡","bank":"汇丰银行","aliases":["汇丰 滙豐 HSBC Hong Kong"]},"bank-hsbc-visa-signature":{"label":"Visa Signature","bank":"汇丰银行","aliases":["汇丰 滙豐 HSBC Hong Kong"]},"bank-sc-hk-sc-cf2":{"label":"Smart 信用卡","bank":"渣打银行","aliases":["渣打 Standard Chartered SCB"]},"bank-sc-hk-sccc-180":{"label":"Simply Cash Visa","bank":"渣打银行","aliases":["渣打 Standard Chartered SCB"]},"bank-sc-hk-cc-apoint-card":{"label":"A.Point","bank":"渣打银行","aliases":["渣打 Standard Chartered SCB"]},"bank-chase-sapphire-preferredcard":{"label":"Sapphire Preferred","bank":"大通银行","aliases":["摩根大通 Chase JPMorgan"]},"bank-chase-sapphire-reserve-card":{"label":"Sapphire Reserve","bank":"大通银行","aliases":["摩根大通 Chase JPMorgan"]},"bank-chase-united-explorer":{"label":"United Explorer","bank":"大通银行","aliases":["摩根大通 Chase JPMorgan"]},"bank-chase-united-quest":{"label":"United Quest","bank":"大通银行","aliases":["摩根大通 Chase JPMorgan"]},"bank-dbs-dbs-chromo-card":{"label":"Chromo","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-dbs-dbs-altitude-visa-card":{"label":"Altitude Visa Signature","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-dbs-dbs-altitude-amex-card":{"label":"Altitude American Express","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-dbs-dbs-yuu-visa-card":{"label":"yuu Visa","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-dbs-dbs-womans-world-card":{"label":"Woman’s World Mastercard","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-dbs-dbs-esso-mastercard-card":{"label":"Esso Mastercard","bank":"星展银行","aliases":["星展 DBS Singapore"]},"bank-citi-citi-strata-elite-credit-card":{"label":"Strata Elite","bank":"花旗银行","aliases":["花旗 Citi Citibank"]},"bank-citi-citi-double-cash-credit-card":{"label":"Double Cash","bank":"花旗银行","aliases":["花旗 Citi Citibank"]},"bank-citi-citi-aadvantage-globe-mastercard":{"label":"AAdvantage Globe","bank":"花旗银行","aliases":["花旗 Citi Citibank"]},"bank-citi-citi-strata-credit-card":{"label":"Strata","bank":"花旗银行","aliases":["花旗 Citi Citibank"]},"bank-citi-citi-aadvantage-platinum-elite-credit-card":{"label":"AAdvantage Platinum Select","bank":"花旗银行","aliases":["花旗 Citi Citibank"]},"bank-american-gold-card":{"label":"金卡 Gold","bank":"美国运通","aliases":["美运 Amex American Express"]},"bank-american-platinum-card":{"label":"白金卡 Platinum","bank":"美国运通","aliases":["美运 Amex American Express"]},"bank-american-blue-cash-everyday":{"label":"Blue Cash Everyday","bank":"美国运通","aliases":["美运 Amex American Express"]},"bank-american-green-card":{"label":"绿卡 Green","bank":"美国运通","aliases":["美运 Amex American Express"]}});
// Shipped official bank faces; provenance and file hashes are in assets/banks/catalog.json.
Object.assign(FACES,{
  "bank-icbc-peony-unionpay-platinum":{"label":"牡丹白金信用卡（银联标准）","bank":"中国工商银行","aliases":["工行 工商 ICBC Industrial and Commercial Bank of China"]},
  "bank-icbc-peony-mastercard-platinum":{"label":"牡丹万事达白金信用卡","bank":"中国工商银行","aliases":["工行 工商 ICBC Industrial and Commercial Bank of China"]},
  "bank-icbc-premier-unionpay-platinum":{"label":"尊尚白金信用卡（银联品牌）","bank":"中国工商银行","aliases":["工行 工商 ICBC Industrial and Commercial Bank of China"]},
  "bank-icbc-jcb-single":{"label":"工银JCB单标识信用卡","bank":"中国工商银行","aliases":["工行 工商 ICBC Industrial and Commercial Bank of China"]},
  "bank-icbc-amex-red":{"label":"工银信用卡·美国运通®耀红卡","bank":"中国工商银行","aliases":["工行 工商 ICBC Industrial and Commercial Bank of China"]},
  "bank-ccb-long-global":{"label":"龙卡全球支付卡","bank":"中国建设银行","aliases":["建行 建设 CCB China Construction Bank"]},
  "bank-ccb-long-family":{"label":"龙卡家庭挚爱卡","bank":"中国建设银行","aliases":["建行 建设 CCB China Construction Bank"]},
  "bank-ccb-line-friends":{"label":"LINEFRIENDS信用卡","bank":"中国建设银行","aliases":["建行 建设 CCB China Construction Bank"]},
  "bank-ccb-barbie-60":{"label":"芭比美丽60周年卡","bank":"中国建设银行","aliases":["建行 建设 CCB China Construction Bank"]},
  "bank-bocom-hilton-elite-platinum":{"label":"希尔顿万事达超逸白金卡","bank":"交通银行","aliases":["交行 BOCOM Bank of Communications BankComm"]},
  "bank-bocom-hilton-world":{"label":"希尔顿万事达世界卡","bank":"交通银行","aliases":["交行 BOCOM Bank of Communications BankComm"]},
  "bank-bocom-pet":{"label":"爱宠信用卡","bank":"交通银行","aliases":["交行 BOCOM Bank of Communications BankComm"]},
  "bank-spdb-china-southern":{"label":"浦发银行南航联名卡","bank":"浦发银行","aliases":["浦发 上海浦东发展银行 SPDB Shanghai Pudong Development Bank"]},
  "bank-spdb-unionpay-diamond":{"label":"浦发银联钻石信用卡","bank":"浦发银行","aliases":["浦发 上海浦东发展银行 SPDB Shanghai Pudong Development Bank"]},
  "bank-hangseng-travel-plus":{"label":"Hang Seng Travel+ Visa Signature Card","bank":"恒生银行","aliases":["恒生 恆生 Hang Seng HASE"]},
  "bank-hangseng-enjoy":{"label":"Hang Seng enJoy Card","bank":"恒生银行","aliases":["恒生 恆生 Hang Seng HASE"]},
  "bank-hangseng-university-visa-platinum":{"label":"Hang Seng University Visa Platinum Card","bank":"恒生银行","aliases":["恒生 恆生 Hang Seng HASE"]},
  "bank-abc-visa-global-business-platinum":{"label":"Visa全球支付白金卡（商务版）","bank":"中国农业银行","aliases":["农行 农业 ABC Agricultural Bank of China"]},
  "bank-abc-mastercard-zunran-platinum-ai":{"label":"万事达尊然白金卡（智享AI版）","bank":"中国农业银行","aliases":["农行 农业 ABC Agricultural Bank of China"]},
  "bank-abc-amex-green-starry":{"label":"运通环保卡（守望繁星版）","bank":"中国农业银行","aliases":["农行 农业 ABC Agricultural Bank of China"]},
  "bank-bochk-cheers":{"label":"BOC Cheers Card（双卡面）","bank":"中银香港","aliases":["中銀香港 中银香港 中国银行（香港） BOCHK Bank of China Hong Kong"]},
  "bank-bochk-chill":{"label":"BOC Chill Card（双卡面）","bank":"中银香港","aliases":["中銀香港 中银香港 中国银行（香港） BOCHK Bank of China Hong Kong"]},
  "bank-bochk-go":{"label":"BOC Go Card（双卡面）","bank":"中银香港","aliases":["中銀香港 中银香港 中国银行（香港） BOCHK Bank of China Hong Kong"]},
  "bank-bochk-taobao-world":{"label":"BOC Taobao World Mastercard","bank":"中银香港","aliases":["中銀香港 中银香港 中国银行（香港） BOCHK Bank of China Hong Kong"]}
});
// 2026-12-06 补充官方卡面；来源见 assets/banks/catalog.json。
Object.assign(FACES,{"bank-capitalone-platinum":{"label":"Platinum Mastercard","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-venture":{"label":"Venture Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-quicksilver":{"label":"Quicksilver Cash Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-venture-x":{"label":"Venture X Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-ventureone":{"label":"VentureOne Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-savor":{"label":"Savor Cash Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-savorone":{"label":"SavorOne","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-capitalone-quicksilverone":{"label":"QuicksilverOne Rewards","bank":"Capital One","aliases":["Capital One","CapitalOne","第一资本"]},"bank-discover-cash-back":{"label":"Discover it Cash Back","bank":"Discover","aliases":["Discover","发现卡"]},"bank-discover-student-cash-back":{"label":"Discover it Student Cash Back","bank":"Discover","aliases":["Discover","发现卡"]},"bank-discover-chrome":{"label":"Discover it Student Chrome","bank":"Discover","aliases":["Discover","发现卡"]},"bank-discover-miles":{"label":"Discover it Miles","bank":"Discover","aliases":["Discover","发现卡"]},"bank-discover-nhl":{"label":"Discover it NHL","bank":"Discover","aliases":["Discover","发现卡"]},"bank-wellsfargo-active-cash":{"label":"Active Cash","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-reflect":{"label":"Reflect","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-autograph":{"label":"Autograph","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-signify":{"label":"Signify Business Cash","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-autograph-journey":{"label":"Autograph Journey","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-choice-privileges":{"label":"Choice Privileges Mastercard","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-wellsfargo-choice-privileges-select":{"label":"Choice Privileges Select Mastercard","bank":"富国银行","aliases":["富国","Wells Fargo"]},"bank-american-gold-delta-skymiles":{"label":"Delta SkyMiles Gold","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-american-delta-reserve":{"label":"Delta SkyMiles Reserve","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-american-hilton-honors-surpass":{"label":"Hilton Honors Surpass","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-american-hilton-honors-aspire":{"label":"Hilton Honors Aspire","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-american-marriott-bonvoy-bevy-card":{"label":"Marriott Bonvoy Bevy","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-american-marriott-bonvoy-brilliant-card":{"label":"Marriott Bonvoy Brilliant","bank":"美国运通","aliases":["美运","Amex","American Express"]},"bank-psbc-jd":{"label":"京东联名信用卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-mastercard-world-enjoy":{"label":"万事达悦享世界卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-mastercard-world-shine":{"label":"万事达耀享世界卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-global-green":{"label":"环球小绿卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-huixiaofei":{"label":"惠消费主题卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-dingsheng-platinum":{"label":"鼎盛白金信用卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-psbc-dingchang-platinum":{"label":"鼎昌白金信用卡","bank":"中国邮政储蓄银行","aliases":["邮储","邮政储蓄","PSBC","Postal Savings Bank of China"]},"bank-cmbc-elite-platinum":{"label":"民生精英白金信用卡","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-china-southern":{"label":"民生南航明珠信用卡","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-mastercard-platinum":{"label":"民生万事达卡标准白金信用卡（双应用芯片卡）","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-more-world":{"label":"民生MORE世界信用卡","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-standard":{"label":"民生标准信用卡","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-shangri-la":{"label":"民生香格里拉联名信用卡","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cmbc-amex-elite-platinum":{"label":"民生美国运通®精英白金卡（人民币卡）","bank":"民生银行","aliases":["民生","CMBC","China Minsheng Bank"]},"bank-cib-xing-visa-elite":{"label":"行卡Visa白金信用卡（精英版）","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-cib-youth-platinum":{"label":"兴青年白金信用卡","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-bofa-customized-cash":{"label":"Customized Cash Rewards","bank":"美国银行","aliases":["美国银行","美银","BOFA","Bank of America"]},"bank-apple-titanium":{"label":"Apple Card 钛金卡","bank":"Apple Card","aliases":["Apple","苹果","Apple Card"]},"bank-cgb-car-owner":{"label":"广发车主卡","bank":"广发银行","aliases":["广发","CGB","China Guangfa Bank"]},"bank-cgb-car-owner-elite":{"label":"广发车主精英白金卡","bank":"广发银行","aliases":["广发","CGB","China Guangfa Bank"]},"bank-cgb-china-southern":{"label":"广发南航明珠卡","bank":"广发银行","aliases":["广发","CGB","China Guangfa Bank"]},"bank-cgb-mastercard-world":{"label":"广发万事达臻瑞世界卡","bank":"广发银行","aliases":["广发","CGB","China Guangfa Bank"]},"bank-cgb-mastercard-world-black":{"label":"广发万事达臻瑞世界黑卡","bank":"广发银行","aliases":["广发","CGB","China Guangfa Bank"]},"bank-cmb-all-currency-platinum":{"label":"全币种国际白金卡","bank":"招商银行","aliases":["招行","招商","CMB","China Merchants Bank"]},"bank-cib-car-owner-elite":{"label":"车主精锐白金信用卡","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-cib-china-eastern-platinum":{"label":"东航万事达白金信用卡标准版（双应用芯片版）","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-cib-youyi-business-platinum":{"label":"悠逸商旅白金信用卡","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-cib-youyue-health-platinum":{"label":"悠悦健康白金信用卡","bank":"兴业银行","aliases":["兴业","CIB","Industrial Bank"]},"bank-chase-world-of-hyatt":{"label":"World of Hyatt","bank":"大通银行","aliases":["摩根大通","大通","Chase","JPMorgan"]},"bank-chase-marriott-bonvoy-boundless":{"label":"Marriott Bonvoy Boundless","bank":"大通银行","aliases":["摩根大通","大通","Chase","JPMorgan"]}});
Object.assign(FACES,{"bank-boc-bilibili-2233-mastercard-landscape":{"label":"哔哩哔哩2233 · 万事达（横版）","bank":"中国银行","aliases":["中行","223","2233","哔哩哔哩","B站","bilibili","千里江山","mastercard"]},"bank-boc-bilibili-2233-mastercard-portrait":{"label":"哔哩哔哩2233 · 万事达（竖版）","bank":"中国银行","aliases":["中行","223","2233","哔哩哔哩","B站","bilibili","千里江山","mastercard"]},"bank-boc-bilibili-2233-unionpay-landscape":{"label":"哔哩哔哩2233 · 银联（横版）","bank":"中国银行","aliases":["中行","223","2233","哔哩哔哩","B站","bilibili","千里江山","unionpay"]},"bank-boc-bilibili-2233-unionpay-portrait":{"label":"哔哩哔哩2233 · 银联（竖版）","bank":"中国银行","aliases":["中行","223","2233","哔哩哔哩","B站","bilibili","千里江山","unionpay"]},"bank-citic-mastercard-gold-single":{"label":"万事达单币标准金卡","bank":"中信银行","aliases":["中信","万事达金卡","Mastercard Gold","单币","标准金卡"]},"bank-cmb-all-currency-visa-black":{"label":"全币种国际信用卡（黑色Visa芯片版）","bank":"招商银行","aliases":["招行","CMB","China Merchants Bank","Visa Signature","全币种国际信用卡","黑色Visa"]}});
Object.assign(FACES,{"bank-cmb-mbti-unionpay":{"label":"MBTI信用卡（银联版）","bank":"招商银行","aliases":["招行","CMB","China Merchants Bank","MBTI","银联MBTI信用卡","MBTI卡","我有我色彩"]}});
/* 银行卡面目录以 assets/banks/catalog.json 为准：自托管时可在该目录追加自己的卡面
   （同名 .webp + catalog 条目，例如用 docker compose 挂载），这里在启动后补进卡面选择器。 */
fetch('/assets/banks/catalog.json',{mode:'same-origin',credentials:'same-origin',cache:'no-cache'}).then(r=>r.ok?r.json():[]).then(rows=>{
  let added=false;
  for(const r of Array.isArray(rows)?rows:[]){
    if(typeof r?.key!=='string'||!/^bank-[a-z0-9][a-z0-9-]{0,100}$/.test(r.key)||Object.hasOwn(FACES,r.key))continue;
    FACES[r.key]={label:String(r.label||r.key),bank:String(r.bank||''),aliases:Array.isArray(r.aliases)?r.aliases.map(String):[],...(typeof r.sha256==='string'?{assetVersion:r.sha256.slice(0,12)}:{})};
    FACE_SEARCH[r.key]=faceQuery([r.key,FACES[r.key].bank,FACES[r.key].label,...FACES[r.key].aliases].join(' '));apiFaces[r.key]=r.key;added=true;
  }
  // 卡片读取时会把未知卡面换成默认卡面，补进目录后重新读取一次
  if(added&&authed)void refreshData();
}).catch(()=>{});
const PRE={d1:{l:'每日',u:'day',n:1},w1:{l:'每周',u:'week',n:1},m1:{l:'每月',u:'month',n:1},m3:{l:'每季度',u:'month',n:3},m6:{l:'每半年',u:'month',n:6},y1:{l:'每年',u:'year',n:1},multi:{l:'多年（每 N 年）'},custom:{l:'自定义（每 N 天/周/月/年）'}};
const ICON={
  subs:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
  cards:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/></svg>',
  stats:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/></svg>',
  remind:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/></svg>',
  account:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'
};
const EMPTY_SVG='<svg viewBox="0 0 84 84" aria-hidden="true"><rect x="14" y="18" width="50" height="58" rx="10" fill="#e8e1d1"/><rect x="22" y="10" width="50" height="58" rx="10" fill="#fffdf8" stroke="#d8cfbb" stroke-width="2"/><path d="M33 28h28M33 37h20M33 46h24" stroke="#c7bca3" stroke-width="3" stroke-linecap="round"/></svg>';

/* ================= 数据 ================= */
const db={subs:[],cards:[],budgets:[],defaults:[7,1,0]};
const apiKinds={rec:'recurring',trial:'trial',once:'once',life:'lifetime'};
const apiFaces={ink:'ink',sunset:'clay',ocean:'ocean',sand:'jade',
  ...Object.fromEntries(Object.keys(FACES).filter(k=>k.startsWith('net-')||FACES[k].bank).map(k=>[k,k]))};
const routeId=v=>Number.isSafeInteger(v)&&v>0?String(v):null;
const sameImagePath=(src,id,collection,tail)=>typeof src==='string' && /^[1-9][0-9]*$/.test(id||'') &&
  new RegExp(`^/api/${collection}/${id}/${tail}(?:\\?v=[0-9]+)?$`).test(src) ? src : '';
let tg=null,tgOwnerDraft=null,tgErr='',tgMsg=null;
let authed=false, draft=null, view='subs', ctx=null, cardDraft=null;
let epoch=0, readSeq=0, serverDay=null, pending=false, resuming=null, logoutPending=false;
const reads={subscriptions:'订阅', cards:'卡包', telegram:'提醒设置', budgets:'预算'}, loaded=new Set(), failed=new Set();
const filterDefaults={tab:'all',q:'',type:'',mode:'',cat:'',sort:'due'};
const filt={...filterDefaults};
const byId=id=>db.subs.find(s=>s.id===id);
const cardById=id=>db.cards.find(c=>c.id===id);
const cardName=id=>{const c=id&&cardById(id);return c?c.name:''};
const chLabel=s=>s.paymentMethod;
const usableDate=s=>{
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const {y,m,d}=P(s);return y>=1&&m>=1&&m<=12&&d>=1&&d<=dim(y,m);
};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function subscription(item){
  const id=routeId(item?.id), type=Object.keys(apiKinds).find(k=>apiKinds[k]===item?.kind);
  if(!id||!type||typeof item.amount!=='string'||!/^\d+(?:\.\d+)?$/.test(item.amount)||!/^[A-Z]{3}$/.test(item.currency)||typeof item.name!=='string')throw new Error('服务器返回了无效的订阅记录。');
  const paymentMethod=typeof item.payment_method==='string'?item.payment_method:'';
  const channel=paymentMethod ? Object.keys(CH).find(k=>k&&k!=='custom'&&CH[k]===paymentMethod)||'custom' : '';
  const val=item.icon;let icon=null;
  if(val?.type==='builtin'&&(BUILTIN_MAP.has(val.key)||isLibraryKey(val.key)))icon={type:'builtin',key:val.key};
  if(val?.type==='upload'||val?.type==='url'){
    const src=sameImagePath(val.src,id,'subscriptions','icon')||(val.type==='url'&&safeIconURL(val.src));
    if(src)icon={type:val.type,src};
  }
  const days=Array.isArray(item.reminders)?item.reminders.filter(n=>Number.isSafeInteger(n)&&n>=0):[];
  const due=usableDate(item.due)?item.due:null,cardId=routeId(item.card_id);
  if((type!=='life'&&!due)||(item.card_id!=null&&!cardId))throw new Error('服务器返回了无效的日期或卡片关联。');
  return {id,type,name:item.name,amount:item.amount,currency:item.currency,
    cycle:type==='rec'?{unit:item.period,n:item.interval}:null,due,mode:type==='rec'?item.mode:null,
    channel,channelCustom:channel==='custom'?paymentMethod:'',paymentMethod,cardId,icon,
    anchor:item.anchor_day===0?31:Number.isInteger(item.anchor_day)&&item.anchor_day>=1&&item.anchor_day<=31?item.anchor_day:due?anchorOf(due):null,
    remind:{on:!!days.length,days},note:typeof item.note==='string'?item.note:'',
    history:Array.isArray(item.history)?item.history.filter(h=>usableDate(h?.from)&&usableDate(h.to)&&typeof h.at==='string'):[],
    status:['active','paused','archived'].includes(item.status)?item.status:'active',category:typeof item.category==='string'?item.category:'',
    batchRevision:typeof item.batch_revision==='string'&&/^[0-9a-f]{64}$/.test(item.batch_revision)?item.batch_revision:null,
    manageUrl:typeof item.manage_url==='string'&&/^https?:\/\//i.test(item.manage_url)?item.manage_url:'',
    endDate:usableDate(item.end_date)?item.end_date:null,cancelPlanned:item.cancel_planned===true,cancelBy:usableDate(item.cancel_by)?item.cancel_by:null,
    priceHistory:Array.isArray(item.price_history)?item.price_history.filter(p=>p&&usableDate(p.effective)):[]};
}
const validCardLast4=v=>typeof v==='string'&&/^[0-9]{4}$/.test(v)&&v.length===4;
const validCardCurrency=v=>typeof v==='string'&&/^[A-Za-z]{3}$/.test(v)&&v.length===3;
const validCardExpiry=v=>typeof v==='string'&&v.length===7&&/^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(v);
function card(item){
  const id=routeId(item?.id);
  if(!id||typeof item.name!=='string')throw new Error('服务器返回了无效的卡片记录。');
  const face=Object.keys(apiFaces).find(k=>apiFaces[k]===item.preset)||'ink';
  return {id,name:item.name,face,img:sameImagePath(item.image_url,id,'cards','image')||null,
    last4:validCardLast4(item.last4)?item.last4:'',currency:validCardCurrency(item.currency)?item.currency.toUpperCase():'',
    expiry:validCardExpiry(item.expiry)?item.expiry:'',note:typeof item.note==='string'?item.note:''};
}
function publicTG(data){return {uid:typeof data.owner_id==='string'?data.owner_id:'',on:data.enabled===true,configured:data.configured===true,hasToken:data.has_token===true}}
function requestError(message,status=0){return Object.assign(new Error(message),{status})}
const inputError=message=>Object.assign(new Error(message),{status:422});
async function api(path, method='GET', data){
  const at=epoch, mutation=method!=='GET';
  let response;
  try {
    response=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',mode:'same-origin',redirect:'error',referrerPolicy:'same-origin',
      ...(data!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  } catch {
    throw requestError(mutation&&path!=='login'?'未收到服务器确认。请刷新核对结果后再试。':'无法连接服务，请检查网络后重试。');
  }
  const answer=await response.json().catch(()=>null);
  if(epoch!==at)throw requestError('会话已变化，请重新登录。',401);
  if(response.status===401&&authed&&path!=='login')expireSession();
  if(!response.ok||!answer||typeof answer!=='object'){
    let message=typeof answer?.error==='string'?answer.error:'服务暂时无法处理请求，请稍后重试。';
    if(path==='telegram'&&data?.token)message=message.replaceAll(data.token,'〔令牌〕');
    throw requestError(message,response.ok?0:response.status);
  }
  return answer;
}
function requireItems(answer,adapt){
  if(!Array.isArray(answer.items))throw new Error('未收到有效列表。');
  return answer.items.map(adapt);
}
async function refreshData(){
  if(!authed)return;
  const seq=++readSeq, at=epoch, keys=Object.keys(reads);
  const results=await Promise.allSettled(keys.map(key=>api(key)));
  if(!authed||seq!==readSeq||at!==epoch)return;
  keys.forEach((key,i)=>{
    try{
      const result=results[i];if(result.status!=='fulfilled')throw result.reason;
      const data=result.value;
      if(key==='subscriptions'){
        if(!validDate(data.today))throw new Error('服务器日期无效。');
        db.subs=requireItems(data,subscription);serverDay=data.today;
      }else if(key==='cards')db.cards=requireItems(data,card);
      else if(key==='budgets')db.budgets=(Array.isArray(data.items)?data.items:[]).filter(b=>/^[A-Z]{3}$/.test(b?.currency)&&/^\d+(?:\.\d+)?$/.test(b.amount));
      else tg=publicTG(data);
      loaded.add(key);failed.delete(key);
    }catch{failed.add(key)}
  });
  render();
}
function updatedSub(data){
  const item=subscription(data.item);++readSeq;
  db.subs=[...db.subs.filter(x=>x.id!==item.id),item];return item;
}
function updatedCard(data){
  const item=card(data.item);++readSeq;
  db.cards=[...db.cards.filter(x=>x.id!==item.id),item].sort((a,b)=>Number(a.id)-Number(b.id));return item;
}
const uncertain=e=>!e.status||e.status>=500;
function setInert(){
  const m=$('#mLayer').classList.contains('show'),c=$('#cLayer').classList.contains('show');
  $('#app').inert=m||c;
  $('#mBox').inert=c||pending;
  $('#view').inert=pending;
  syncBulkTools();
}
async function writeJob(task,onError=error=>toast(error.message)){
  if(pending||!authed)return false;
  pending=true;setInert();
  try{await task();return true}
  catch(error){if(authed)onError(error);return false}
  finally{pending=false;setInert()}
}

/* Display preference is local only; reference FX never mutates ledger data. */
let displayCur='';try{const c=localStorage.getItem('renewal-display-currency')||'';if(/^[A-Z]{3}$/.test(c))displayCur=c}catch{}
let fxData=null,fxBusy=false,fxError='',fxAttempt=0;
const DISPLAY_CURRENCIES={CNY:'人民币',USD:'美元',HKD:'港币',EUR:'欧元',GBP:'英镑',JPY:'日元',SGD:'新加坡元',CAD:'加元',AUD:'澳元'};
function converted(amount,currency){
  const value=Number(amount);
  if(!displayCur||displayCur===currency)return {amount:value,currency,converted:false};
  const from=fxData?.rates?.[currency],to=fxData?.rates?.[displayCur];
  if(!(from>0&&to>0))return null;
  const result=value/from*to;return Number.isFinite(result)?{amount:result,currency:displayCur,converted:true}:null;
}
function homeMoneyHTML(amount,currency){const v=converted(amount,currency);return v?(v.converted?'<span class="fx-approx">≈</span>':'')+moneyHTML(v.amount,v.currency):moneyHTML(amount,currency)+'<span class="fx-missing">原币</span>'}
function homeMoney(amount,currency){const v=converted(amount,currency);return v?(v.converted?'≈ ':'')+money(v.amount,v.currency):money(amount,currency)+'（原币）'}
function originalHint(amount,currency){return displayCur&&currency!==displayCur?'<small class="fx-original">原价 '+esc(money(amount,currency))+'</small>':''}
function convertedTotals(totals){
  if(!displayCur)return {totals,complete:true};
  const out=Object.create(null);let complete=true;
  for(const [c,a] of Object.entries(totals)){const v=converted(a,c);if(!v){complete=false;out[c]=(out[c]||0)+a}else out[v.currency]=(out[v.currency]||0)+v.amount}
  return {totals:out,complete};
}
function fxPicker(){
  const codes=[...new Set([...Object.keys(DISPLAY_CURRENCIES),...Object.keys(fxData?.rates||{}),...(displayCur?[displayCur]:[])])];
  return '<select id="displayCurrency" aria-label="显示币种"><option value="">原币显示</option>'+codes.map(c=>'<option value="'+c+'"'+(displayCur===c?' selected':'')+'>折合 '+c+'</option>').join('')+'</select>';
}
function fxStatus(){
  if(!displayCur)return '';
  const missing=[...new Set(db.subs.filter(isActive).map(s=>s.currency).filter(c=>!converted(1,c)))];
  const text=fxBusy?'读取汇率…':fxData?.available?'参考汇率 '+fxData.date.slice(5)+(fxData.stale?' 缓存':'')+(missing.length?' · '+missing.join('、')+' 无汇率':''):(fxError||'汇率暂不可用');
  return '<span class="fx-status" role="status">'+esc(text)+'</span>'+(!fxBusy&&!fxData?.available?'<button type="button" class="fx-retry" id="fxRetry">重试</button>':'');
}
/* 首页金额：按币种合计；选了显示币种时折合，缺汇率的币种分列。 */
function spendBlocks(cur){
  const aggregate=displayCur?convertedTotals(cur):{totals:cur,complete:true},codes=Object.keys(aggregate.totals).sort();
  if(!codes.length)return '<p class="spend-empty">暂无周期订阅</p>';
  const mixed=displayCur&&Object.keys(cur).some(c=>c!==displayCur);
  return codes.map(c=>{const v=aggregate.totals[c],estimated=c===displayCur&&mixed;return '<div class="spend"><span class="spend-code">'+esc(c)+'</span><b class="spend-num">'+(estimated?'<span class="fx-approx">≈</span>':'')+esc(moneyParts(v,c).num)+'</b><span class="spend-sub">全年 '+esc(moneyParts(v*12,c).num)+'</span></div>'}).join('');
}
function totalsText(t){
  const r=displayCur?convertedTotals(t):{totals:t},codes=Object.keys(r.totals).filter(c=>r.totals[c]>0.004).sort();
  return codes.length?codes.map(c=>'<span class="tot">'+moneyHTML(r.totals[c],c)+'</span>').join(''):'<span class="tot is-zero">—</span>';
}
async function loadFX(force=false){
  if(!authed||fxBusy||(!force&&Date.now()-fxAttempt<300000))return;
  fxBusy=true;fxAttempt=Date.now();const at=epoch;fxError='';if(view==='subs')queueMicrotask(()=>authed&&at===epoch&&view==='subs'&&render());
  try{const result=await api('exchange-rates');if(at!==epoch)return;if(result.available&&result.rates&&/^\d{4}-\d{2}-\d{2}$/.test(result.date)){fxData=result}else{fxData=null;fxError=result.message||'汇率暂未取得，保留原币。'}}
  catch(e){if(at===epoch)fxError=e.message}
  finally{fxBusy=false;if(authed&&at===epoch&&(view==='subs'||view==='stats'))render()}
}
document.addEventListener('change',e=>{if(e.target.id!=='displayCurrency'||!authed||pending)return;displayCur=e.target.value;try{localStorage.setItem('renewal-display-currency',displayCur)}catch{}render();if(displayCur)void loadFX()});
document.addEventListener('click',e=>{if(e.target.closest('#fxRetry')&&authed&&!pending)void loadFX(true)});

/* Reconstruct a historical quoted price; never label this as an actual payment. */
function priceAt(s,day){
  let amount=Number(s.amount),currency=s.currency;
  const changes=(s.priceHistory||[]).map((p,i)=>({...p,_i:i})).sort((a,b)=>b.effective.localeCompare(a.effective)||b._i-a._i);
  for(const p of changes)if(p.effective>day){amount=Number(p.old_amount);currency=p.old_currency}
  return {amount,currency};
}
function actualRecords(subs=db.subs){
  const records=[];
  for(const s of subs)for(const h of s.history||[]){const amount=h.paid_amount==null?null:Number(h.paid_amount);const day=typeof h.at==='string'?h.at.slice(0,10):'';if(usableDate(day))records.push({s,h,day,amount:Number.isFinite(amount)&&amount>=0?amount:null,currency:h.paid_currency||s.currency})}
  return records.sort((a,b)=>b.day.localeCompare(a.day)||Number(b.h.id||0)-Number(a.h.id||0));
}
function paidSummary(s){
  const rows=actualRecords([s]),t=Object.create(null);for(const r of rows)if(r.amount!=null)t[r.currency]=(t[r.currency]||0)+r.amount;
  const missing=rows.filter(r=>r.amount==null).length,totals=Object.keys(t).sort().map(c=>money(t[c],c)).join(' · ');
  const p=(s.priceHistory||[]).at(-1);let delta='';
  if(p){const d=Number(p.new_amount)-Number(p.old_amount);delta=p.old_currency===p.new_currency?'最近调价'+(d>0?'上涨 ':d<0?'下降 ':'未变 ')+money(Math.abs(d),p.new_currency)+(Number(p.old_amount)>0?'（'+(Math.abs(d)/Number(p.old_amount)*100).toFixed(1)+'%）':'')+' · '+p.effective+' 生效':'最近调价同时切换币种，金额不直接比较';}
  if(!rows.length&&!delta)return '';
  return '<section class="paid-summary"><span>累计实付</span><b>'+esc(totals||'—')+'</b><small>'+rows.filter(r=>r.amount!=null).length+' 笔'+(missing?' · '+missing+' 笔未填':'')+'</small>'+(delta?'<p>'+esc(delta)+'</p>':'')+'</section>';
}
let statMode='forecast',actualMonth=null;
function statModePicker(){return '<div class="stats-mode seg-pick" role="group" aria-label="统计口径"><button type="button" data-act="stat-mode" data-id="forecast" aria-pressed="'+(statMode==='forecast')+'">预计支出</button><button type="button" data-act="stat-mode" data-id="actual" aria-pressed="'+(statMode==='actual')+'">实际支出</button></div>'}
/* 统计口径的金额换算：单一币种只取该币种；「合计」按参考汇率折合到 fxTarget()。 */
const fxTarget=()=>displayCur||'CNY';
function rateConvert(amount,from,to){
  if(from===to)return amount;
  const a=fxData?.rates?.[from],b=fxData?.rates?.[to];
  if(!(a>0&&b>0))return null;
  const v=amount/a*b;return Number.isFinite(v)?v:null;
}
function statAmount(amount,currency,code){
  if(statCur!=='ALL')return currency===code?amount:null;
  return rateConvert(amount,currency,code);
}
function statCurPick(codes,code,label){
  const merged=codes.length>1;
  if(!merged&&statCur!=='ALL')return '';
  const items=(merged?[['ALL','合计 ≈ '+fxTarget()]]:[]).concat(codes.map(c=>[c,c]));
  return '<div class="seg-pick" role="group" aria-label="'+esc(label)+'">'+items.map(([k,v])=>'<button type="button" data-act="stat-cur" data-id="'+esc(k)+'" aria-pressed="'+(k===statCur||k===code&&statCur!=='ALL')+'">'+esc(v)+'</button>').join('')+'</div>';
}
function fxGap(missing){
  if(statCur!=='ALL')return '';
  if(fxBusy&&!fxData)return '<p class="snote">读取汇率…</p>';
  if(!fxData)return '<p class="snote">汇率暂不可用，请切换到单一币种查看。</p>';
  return missing.size?'<p class="snote">'+esc([...missing].join('、'))+' 缺汇率，未计入</p>':'';
}
function actualStatsView(){
  const records=actualRecords(),codes=[...new Set(records.filter(r=>r.amount!=null).map(r=>r.currency))].sort();
  if(statCur!=='ALL'&&!codes.includes(statCur))statCur=codes.length>1?'ALL':codes[0]||'CNY';
  if(statCur==='ALL'&&codes.length<2)statCur=codes[0]||'CNY';
  const code=statCur==='ALL'?fxTarget():statCur,missing=new Set();
  const known=[];for(const r of records){if(r.amount==null)continue;const v=statAmount(r.amount,r.currency,code);if(v==null){if(statCur==='ALL')missing.add(r.currency);continue}known.push({...r,value:v})}
  const unfilled=records.filter(r=>r.amount==null).length;
  const months=Array.from({length:12},(_,i)=>{const ym=ymAdd(today().slice(0,7),i-11),items=known.filter(r=>r.day.slice(0,7)===ym);return {ym,items,total:items.reduce((a,r)=>a+r.value,0)}});
  if(!months.some(m=>m.ym===actualMonth))actualMonth=months.at(-1).ym;
  const selected=months.find(m=>m.ym===actualMonth),max=Math.max(0,...months.map(m=>m.total));
  const allTotal=known.reduce((t,r)=>t+r.value,0),total12=months.reduce((t,m)=>t+m.total,0);
  const bars=months.map(m=>'<button type="button" class="bar'+(m.ym===actualMonth?' on':'')+'" data-act="stat-actual-month" data-id="'+m.ym+'" aria-pressed="'+(m.ym===actualMonth)+'" aria-label="'+esc(ymLabel(m.ym)+' 实付 '+money(m.total,code))+'"><span class="bar-v">'+(m.total?esc(compact(m.total)):'')+'</span><span class="bar-c"><i style="height:'+(max>0?Math.max(m.total>0?4:0,m.total/max*100):0).toFixed(1)+'%"></i></span><span class="bar-l">'+P(m.ym+'-01').m+'月</span></button>').join('');
  const list=selected.items.length?'<ul class="mlist">'+selected.items.map(r=>'<li><button type="button" data-act="sub-open" data-id="'+esc(r.s.id)+'"><span class="av svc-av">'+svcIcon(chosenIcon(r.s))+'</span><span class="mlist-m"><b>'+esc(r.s.name)+'</b><small>'+esc(r.day)+' 登记</small></span><span class="num">'+(r.currency!==code?'≈ ':'')+esc(moneyParts(r.value,code).num)+'</span></button></li>').join('')+'</ul>':'<p class="mc-empty">该月没有实付记录</p>';
  statPick=statCurPick(codes,code,'实付币种');const head='';
  if(!codes.length)return head+'<section class="scard"><div class="empty"><h3>还没有实付记录</h3><p>记录续费时填上实付金额，这里就会出现。</p></div></section>';
  return head+'<section class="scard s-hero"><header class="scard-h"><div><h2>近 12 个月实付</h2><p>历史累计 '+moneyHTML(allTotal,code)+(unfilled?' · '+unfilled+' 笔未填':'')+'</p></div><div class="scard-t"><span>近 12 个月</span><b>'+(statCur==='ALL'?'<span class="fx-approx">≈</span>':'')+moneyHTML(total12,code)+'</b></div></header><div class="bars">'+bars+'</div><div class="msel"><div class="msel-h"><b>'+esc(ymLabel(selected.ym))+'</b><span>'+selected.items.length+' 笔 · '+moneyHTML(selected.total,code)+'</span></div>'+list+'</div>'+fxGap(missing)+'</section>';
}
function followSubLink(){
  if(!authed||!loaded.has('subscriptions')||draft||cardDraft||pending||confirmation)return;
  const m=location.hash.match(/^#sub-([1-9][0-9]{0,18})$/);if(!m)return;
  history.replaceState(null,'',location.pathname+location.search);go('subs');openSub(m[1]);
}
window.addEventListener('hashchange',followSubLink);

/* ================= 订阅模块 ================= */
const isEnd=s=>{const p=P(s);return p.d===dim(p.y,p.m)};
const anchorOf=s=>isEnd(s)?31:P(s).d;
const CAT_PRESETS=['AI','影音','音乐','办公','开发','云与服务器','学习','游戏','生活','工具'];
const STATUS_LABEL={paused:'已暂停',archived:'已归档'};
const isActive=s=>s.status==='active';
function cycLabel(c){if(!c)return'—';const k=Object.keys(PRE).find(k=>PRE[k].u===c.unit&&PRE[k].n===c.n);if(k)return PRE[k].l;return'每 '+c.n+' '+({day:'天',week:'周',month:'个月',year:'年'}[c.unit]||'')}
function perMonth(s,force=false){if(s.type!=='rec'||!s.cycle||(!force&&!isActive(s)))return 0;const n=s.cycle.n||1,a=Number(s.amount)||0;return{day:a*(365.2425/12)/n,week:a*(365.2425/12)/7/n,month:a/n,year:a/12/n}[s.cycle.unit]||0}
const dleft=s=>s.due&&usableDate(s.due)?diff(today(),s.due):null;
/* 准备取消：最晚取消日 = 用户填写的日期，否则扣费前一天 */
function cancelDeadline(s){if(!s.cancelPlanned||s.type==='life'||!usableDate(s.due))return null;return s.cancelBy&&usableDate(s.cancelBy)?s.cancelBy:addDays(s.due,-1)}
function isPending(s){if(!isActive(s))return false;const c=cancelDeadline(s);if(c&&diff(today(),c)<=7)return true;const d=dleft(s);if(d==null)return false;return (d>=0&&d<=7)||(d<0&&s.type==='rec'&&s.mode==='manual')}
const catOf=s=>s.category||'';
function categories(){return [...new Set(db.subs.map(catOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh'))}
function match(s){
  const d=dleft(s),q=filt.q.trim().toLowerCase();
  if(filt.tab==='archived')return s.status==='archived'&&(!q||[s.name,s.note,catOf(s)].join(' ').toLowerCase().includes(q));
  if(s.status==='archived')return false;
  const live=isActive(s);
  if(filt.tab==='d30'&&!(live&&d!=null&&d>=0&&d<=30))return false;
  if(filt.tab==='over'&&!(live&&s.type==='rec'&&s.mode==='manual'&&d!=null&&d<0))return false;
  if(filt.tab==='pending'&&!isPending(s))return false;
  if(filt.type&&s.type!==filt.type)return false;
  if(filt.mode&&!(s.type==='rec'&&s.mode===filt.mode))return false;
  if(filt.cat&&(filt.cat==='-'?catOf(s):catOf(s)!==filt.cat))return false;
  if(q&&![s.name,s.note,chLabel(s),cardName(s.cardId),catOf(s)].join(' ').toLowerCase().includes(q))return false;
  return true;
}
function moneyParts(a,cur){
  try{const parts=new Intl.NumberFormat('zh-CN',{style:'currency',currency:cur,currencyDisplay:'code'}).formatToParts(Number(a));
    const num=parts.filter(p=>p.type!=='currency'&&p.type!=='literal').map(p=>p.value).join('').trim();
    if(num)return{code:cur,num};
  }catch(e){}
  return{code:cur,num:Number(a).toFixed(2)};
}
function moneyHTML(a,cur){const p=moneyParts(a,cur);return '<span class="cy">'+esc(p.code)+'</span><span class="num">'+esc(p.num)+'</span>'}
function shortDate(s){if(!usableDate(s))return'';const p=P(s),ty=P(today()).y;return p.y!==ty?p.y+'年'+p.m+'月'+p.d+'日':p.m+'月'+p.d+'日 · 周'+WD[new Date(utc(p.y,p.m-1,p.d)).getUTCDay()]}
const md=s=>{const p=P(s);return p.m+'月'+p.d+'日'};
function relDays(d){return d<0?'已过 '+(-d)+' 天':d===0?'今天':d===1?'明天':d+' 天后'}
function dueBits(s){
  const d=dleft(s);
  if(s.status==='paused')return{tone:'mute',rel:'已暂停',date:s.due?'原到期 '+md(s.due):''};
  if(s.status==='archived')return{tone:'mute',rel:s.endDate&&s.due>s.endDate?'已结束':'已归档',date:s.endDate?'截至 '+shortDate(s.endDate):''};
  if(s.type==='life')return{tone:'mute',rel:'永久有效',date:'无到期日'};
  if(d==null)return{tone:'mute',rel:'—',date:''};
  return{tone:d<0?'bad':d<=7?'warn':'',rel:d<0?(s.type==='rec'?'逾期 '+(-d)+' 天':'已截止'):d===0?'今天':d===1?'明天':d+' 天后',date:shortDate(s.due)};
}
function dueText(s){
  const b=dueBits(s),c=isActive(s)&&cancelDeadline(s);
  const sub=c?'<small class="cancel-by">最晚 '+esc(md(c))+' 取消</small>':(b.date?'<small>'+esc(b.date)+'</small>':'');
  return '<span class="dd'+(b.tone?' '+b.tone:'')+'">'+esc(b.rel)+'</span>'+sub;
}
function badges(s){
  let h='';
  if(s.status!=='active')h+='<span class="bd st">'+STATUS_LABEL[s.status]+'</span>';
  if(s.cancelPlanned&&s.type!=='life'&&isActive(s))h+='<span class="bd cancel">准备取消</span>';
  h+=s.type==='rec'?'<span class="bd '+(s.mode==='auto'?'auto">自动扣款':'manual">手动续费')+'</span>':'<span class="bd '+s.type+'">'+TYPES[s.type]+'</span>';
  if(isActive(s)&&s.type!=='life'&&(!s.remind||!s.remind.on))h+='<span class="bd off">提醒关闭</span>';return h}
function subOps(s){
  if(s.status==='paused')return btn('恢复','sub-resume',s.id,'ghost sm accent')+btn('编辑','sub-edit',s.id,'quiet sm');
  if(s.status==='archived')return btn('恢复','sub-resume',s.id,'ghost sm accent');
  return (s.type==='rec'&&s.mode==='manual'&&s.due?btn('已续费','sub-renew',s.id+'|'+s.due,'ghost sm accent'):'')+(s.type==='trial'?btn('转正','sub-convert',s.id,'ghost sm accent'):'')+btn('编辑','sub-edit',s.id,'quiet sm')}
/* 批量操作：选择只属于当前筛选，且保留勾选时看到的版本。 */
const BULK_LIMIT=200;
let bulkOn=false;
const bulkPicked=new Map();
function clearBulk(exit=false){bulkPicked.clear();if(exit)bulkOn=false}
function reconcileBulk(list){
  if(!bulkPicked.size)return;
  const visible=new Map(list.map(s=>[s.id,s.batchRevision]));
  if([...bulkPicked].some(([id,rev])=>visible.get(id)!==rev)){
    clearBulk();toast('所选订阅已变化，请重新勾选。');
  }
}
function bulkCheck(s){
  return `<label class="bulk-pick"><input type="checkbox" data-bulk-id="${esc(s.id)}" aria-label="${esc('选择 '+s.name)}"${bulkPicked.has(s.id)?' checked':''}${!s.batchRevision?' data-bulk-unavailable disabled':''}></label>`;
}
function bulkTools(n){
  return '<div class="bulk-tools">'+(bulkOn?'':'<span class="subscription-count">'+n+' 项</span>')+btn(bulkOn?'完成':'批量编辑','sub-bulk-toggle','',bulkOn?'pri sm':'quiet sm')+
    (bulkOn?'<span class="bulk-count" id="bulkCount" role="status"></span><div class="bulk-actions" role="group" aria-label="批量操作">'+
      btn('改分类','sub-bulk','category')+btn('换关联卡','sub-bulk','card_id')+
      btn('暂停','sub-bulk','paused')+btn('归档','sub-bulk','archived')+'</div>':'')+'</div>';
}
function syncBulkTools(){
  const clear=$('#bulkClearCategory');
  if(clear){clear.disabled=pending;$('#bulkCategory').disabled=pending||clear.checked}
  const card=$('#bulkCard');if(card)card.disabled=pending;
  const tools=$('.bulk-tools');if(!tools)return;
  tools.querySelector('[data-act="sub-bulk-toggle"]').disabled=pending;
  if(!bulkOn)return;
  const chosen=[...bulkPicked.keys()].map(byId).filter(Boolean);
  const count=tools.querySelector('#bulkCount'),label=`当前列表已选 ${chosen.length} 项`;
  if(count.textContent!==label)count.textContent=label;
  for(const b of tools.querySelectorAll('[data-act="sub-bulk"]')){
    const key=b.dataset.id;
    b.disabled=pending||!chosen.length||(key==='card_id'&&(!loaded.has('cards')||failed.has('cards')))||
      (key==='paused'&&(chosen.some(s=>s.status==='archived')||!chosen.some(isActive)))||
      (key==='archived'&&chosen.every(s=>s.status==='archived'));
  }
  for(const check of document.querySelectorAll('[data-bulk-id]'))check.disabled=pending||check.hasAttribute('data-bulk-unavailable');
}
function pickBulk(check){
  const id=check.dataset.bulkId,s=byId(id);
  if(!bulkOn||view!=='subs'||pending||confirmation||!s?.batchRevision||!match(s)){check.checked=bulkPicked.has(id);return}
  if(check.checked){
    if(bulkPicked.size>=BULK_LIMIT){check.checked=false;return toast(`一次最多选择 ${BULK_LIMIT} 项。`)}
    bulkPicked.set(id,s.batchRevision);
  }else bulkPicked.delete(id);
  syncBulkTools();
}
function confirmBulk(key){
  const items=[...bulkPicked].map(([id,revision])=>({id:Number(id),revision}));
  if(!items.length)return;
  const n=items.length,verb={category:'更改分类',card_id:'更换关联卡',paused:'暂停',archived:'归档'}[key];
  if(!verb)return;
  const hint={category:'填写新分类，或勾选清除分类。',card_id:'只更改本应用记录的关联卡，不会更改实际扣款卡。',
    paused:'暂停后不计入支出预计和提醒，也不会自动顺延。',archived:'归档后不再提醒或计入支出，续费记录会保留。'}[key];
  const extra=key==='category'?'<div class="bulk-field"><label for="bulkCategory">新分类</label><input type="text" id="bulkCategory" maxlength="24" placeholder="可填现有分类或输入新分类" list="bulkCats"><datalist id="bulkCats">'+categories().map(c=>'<option value="'+esc(c)+'"></option>').join('')+'</datalist><label class="bulk-clear"><input type="checkbox" id="bulkClearCategory">清除分类</label></div>':
    key==='card_id'?'<div class="bulk-field"><label for="bulkCard">新关联卡</label><select id="bulkCard"><option value="pick" disabled selected>请选择关联卡</option><option value="">解除关联卡</option>'+db.cards.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></div>':'';
  confirmDo('批量'+verb,`将对当前列表已勾选的 ${n} 项订阅执行「${verb}」。${hint}`,async()=>{
    if(view!=='subs'||items.some(({id,revision})=>{
      const s=byId(String(id));return !s||!match(s)||s.batchRevision!==revision||bulkPicked.get(s.id)!==revision;
    }))throw requestError('所选订阅已变化，未提交批量操作',409);
    let patch;
    if(key==='category'){
      const clear=$('#bulkClearCategory').checked,value=$('#bulkCategory').value.trim();
      if(!clear&&!value)throw inputError('请填写新分类，或勾选清除分类。');
      patch={category:clear?'':value};
    }else if(key==='card_id'){
      const value=$('#bulkCard').value;
      if(value==='pick')throw inputError('请先选择关联卡，或选择解除关联。');
      if(value&&!cardById(value))throw requestError('所选银行卡不存在',409);
      patch={card_id:value?Number(value):null};
    }else patch={status:key};
    const updated=requireItems(await api('subscriptions/batch','POST',{items,patch}),subscription);
    const byUpdated=new Map(updated.map(s=>[s.id,s]));
    if(updated.length!==n||items.some(({id})=>!byUpdated.get(String(id))?.batchRevision))throw new Error('未收到完整结果，请刷新核对。');
    ++readSeq;db.subs=db.subs.map(s=>byUpdated.get(s.id)||s);clearBulk();render();toast(`已对 ${n} 项订阅执行${verb}`);
  },true,error=>{
    if(error.status===404||error.status===409||uncertain(error)){clearBulk();render()}
    return false;
  },extra,{ok:`确认${verb}`});
}
/* 分类色：同一分类全站同一种颜色（按名称散列到 8 色） */
function catTone(c){let h=0;for(const ch of String(c))h=(h*31+ch.codePointAt(0))>>>0;return h%8}
function catChip(c){return c?'<span class="chip" data-tone="'+catTone(c)+'">'+esc(c)+'</span>':''}
/* 当前周期已过去的比例，仅启用中、未逾期的周期订阅 */
function cycleProgress(s){
  if(!isActive(s)||s.type!=='rec'||!s.cycle||!usableDate(s.due))return null;
  const d=dleft(s);if(d==null||d<0)return null;
  const len={day:1,week:7,month:30.4375,year:365.2425}[s.cycle.unit]*(s.cycle.n||1);
  return len>0?Math.max(0,Math.min(1,1-d/len)):null;
}
function subRow(s){
  const b=dueBits(s);
  const meta=[chLabel(s),cardName(s.cardId)].filter(Boolean).map(esc).join('<i aria-hidden="true">·</i>');
  const tone=isActive(s)&&cancelDeadline(s)&&diff(today(),cancelDeadline(s))<=7?'bad':b.tone;
  const p=cycleProgress(s);
  return '<article class="subscription-tile'+(bulkOn?' has-bulk':'')+(tone?' tone-'+tone:'')+(isActive(s)?'':' is-off')+'" data-act="sub-open" data-id="'+esc(s.id)+'">'+(bulkOn?bulkCheck(s):'')+'<div class="subscription-tile-head"><span class="av svc-av">'+svcIcon(chosenIcon(s))+'</span>'+
  '<div class="rmain"><button type="button" class="nmt" data-act="sub-open" data-id="'+esc(s.id)+'">'+esc(s.name)+'</button>'+
  '<div class="nm">'+catChip(catOf(s))+badges(s)+'</div></div></div>'+
  '<div class="amt"><b>'+homeMoneyHTML(s.amount,s.currency)+'</b><small>'+esc(s.type==='rec'?cycLabel(s.cycle):TYPES[s.type])+(meta?'<span class="amt-meta"><i aria-hidden="true">·</i>'+meta+'</span>':'')+'</small>'+originalHint(s.amount,s.currency)+'</div>'+
  '<div class="subscription-tile-foot">'+(p!=null?'<span class="cyc" aria-hidden="true"><i style="width:'+(p*100).toFixed(1)+'%"></i></span>':'')+'<div class="due">'+dueText(s)+'</div><div class="ops">'+subOps(s)+'</div></div></article>';
}
/* 首页重点：深绿汇总右侧放「下一笔」，下方一排「接下来」按时间排开 */
function upcomingSubs(){return db.subs.filter(s=>{const d=dleft(s);return isActive(s)&&s.type!=='life'&&d!=null&&(d>=0||(s.type==='rec'&&s.mode==='manual'))}).sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0)}
function nextUp(c=upcomingSubs()){
  const s=c[0];
  if(!s)return '<div class="hero-next is-empty"><span class="hn-l">下一笔</span><p>近期没有要续费的</p></div>';
  const d=dleft(s),b=dueBits(s),cx=cancelDeadline(s);
  const big=d>0?'<b>'+d+'</b><span>天后</span>':d===0?'<b>今天</b>':'<span>逾期</span><b>'+(-d)+'</b><span>天</span>';
  return '<div class="hero-next'+(b.tone?' tone-'+b.tone:'')+'"><span class="hn-l">下一笔</span>'+
    '<button type="button" class="next-b" data-act="sub-open" data-id="'+esc(s.id)+'"><span class="av svc-av">'+svcIcon(chosenIcon(s))+'</span>'+
    '<span class="next-m"><b>'+esc(s.name)+'</b><small'+(cx?' class="cancel-by"':'')+'>'+esc(cx?'准备取消 · 最晚 '+shortDate(cx).split(' · ')[0]:b.date)+'</small></span></button>'+
    '<div class="next-d">'+big+'</div>'+
    '<div class="next-f"><span class="next-amt">'+homeMoneyHTML(s.amount,s.currency)+originalHint(s.amount,s.currency)+'</span>'+(s.type==='rec'&&s.mode==='manual'?btn('已续费','sub-renew',s.id+'|'+s.due,'sm hn-btn'):s.type==='rec'?'<span class="hn-auto">自动扣款</span>':'')+'</div></div>';
}
function soonStrip(c=upcomingSubs()){
  const later=c.slice(1,5);if(!later.length)return '';
  return '<section class="soon" aria-labelledby="soonH"><div class="soon-h"><h2 id="soonH">接下来</h2>'+(c.length>5?'<span>共 '+(c.length-1)+' 项</span>':'')+'</div><div class="soon-list">'+
    later.map(x=>{const bx=dueBits(x),d=dleft(x);const n=d>1?'<b>'+d+'</b><span>天后</span>':d===1?'<b>明天</b>':d===0?'<b>今天</b>':'<span>逾期</span><b>'+(-d)+'</b><span>天</span>';
      return '<button type="button" class="soon-i'+(bx.tone?' tone-'+bx.tone:'')+'" data-act="sub-open" data-id="'+esc(x.id)+'"><span class="av svc-av">'+svcIcon(chosenIcon(x))+'</span>'+
        '<span class="soon-n">'+esc(x.name)+'</span><span class="soon-f"><span class="num">'+esc(homeMoney(x.amount,x.currency))+'</span><small>'+esc(shortDate(x.due).split(' · ')[0])+'</small></span><span class="soon-d">'+n+'</span></button>'}).join('')+'</div></section>';
}
/* 本月计划：本月内全部到期与预计（已登记的按实付，未填实付按当前价），仅启用中的项目 */
function monthPlan(ym){
  const t=Object.create(null);
  for(const evs of eventsForMonth(ym).values())for(const e of evs){
    if(e.s.type!=='rec')continue;
    const quote=priceAt(e.s,e.day);let a=quote.amount,c=quote.currency;
    if(e.paid){const h=e.h;if(h&&h.paid_amount!=null){a=Number(h.paid_amount);c=h.paid_currency||c}else{const quote=priceAt(e.s,e.day);a=quote.amount;c=quote.currency}}
    else if(!isActive(e.s))continue;
    if(Number.isFinite(a))t[c]=(t[c]||0)+a;
  }
  return t;
}
function budgetLine(code,plan){
  const b=db.budgets.find(x=>x.currency===code);if(!b)return '';
  const cap=Number(b.amount),used=plan[code]||0,left=cap-used,pct=cap>0?Math.min(100,used/cap*100):100;
  return '<div class="bline'+(left<0?' over':pct>=85?' near':'')+'"><span class="btext"><b>'+esc(code)+' 预算</b>'+esc(moneyParts(used,code).num)+' / '+esc(moneyParts(cap,code).num)+'<em>'+(left<0?'超出 '+esc(moneyParts(-left,code).num):'剩 '+esc(moneyParts(left,code).num))+'</em></span><span class="bbar"><i style="width:'+pct.toFixed(1)+'%"></i></span></div>';
}
function subsView(){
  const cur=Object.create(null);let n30=0,nov=0,npd=0,narc=0;
  for(const s of db.subs){
    if(s.status==='archived'){narc++;continue}
    const m=perMonth(s);if(s.type==='rec'&&isActive(s))cur[s.currency]=(cur[s.currency]||0)+m;
    if(!isActive(s))continue;
    const d=dleft(s);if(d!=null&&d>=0&&d<=30)n30++;if(s.type==='rec'&&s.mode==='manual'&&d!=null&&d<0)nov++;if(isPending(s))npd++}
  const plan=monthPlan(today().slice(0,7));
  const due=Object.create(null);for(const x of payable(today().slice(0,7)))due[x.currency]=(due[x.currency]||0)+x.amount;
  const budgets=db.budgets.map(b=>budgetLine(b.currency,plan)).join('');
  const nact=db.subs.filter(s=>isActive(s)&&s.type==='rec').length;
  const up=upcomingSubs();
  const hero='<section class="hero"><div class="hero-main"><div class="hero-h"><h2>每月固定支出</h2>'+fxStatus()+'</div><div class="curs">'+spendBlocks(cur)+'</div>'+
    '<dl class="hero-stats"><div><dt>本月还要付</dt><dd>'+totalsText(due)+'</dd></div><div><dt>30 天内到期</dt><dd><b>'+n30+'</b> 项</dd></div><div><dt>周期订阅</dt><dd><b>'+nact+'</b> 项</dd></div></dl>'+
    (budgets?'<div class="hero-budgets">'+budgets+'</div>':'')+'</div>'+nextUp(up)+'</section>';
  const live=db.subs.filter(s=>s.status!=='archived').length;
  const tabs=[['all','全部',live],['d30','30 天内',n30],['over','已逾期',nov],['pending','待处理',npd]];
  let list=db.subs.filter(match);
  reconcileBulk(list);
  const k=filt.sort;
  const rank=s=>s.status==='paused'?1:0;
  const byDue=(a,b)=>(a.due||'9999')<(b.due||'9999')?-1:(a.due||'9999')>(b.due||'9999')?1:0;
  const catKey=s=>catOf(s)||'\uffff';
  list.sort((a,b)=>rank(a)-rank(b)||(k==='name'?a.name.localeCompare(b.name,'zh'):k==='amount'?(b.amount-a.amount):k==='cat'?(catKey(a).localeCompare(catKey(b),'zh')||byDue(a,b)):byDue(a,b)));
  const opt=(o,v)=>Object.keys(o).map(x=>'<option value="'+esc(x)+'"'+(x===v?' selected':'')+'>'+esc(o[x])+'</option>').join('');
  let rows='';
  rows='<div class="subscription-grid">'+list.map(subRow).join('')+'</div>';
  const cats=categories();
  const catSel=cats.length?'<select data-f="cat"><option value="">全部分类</option>'+cats.map(c=>'<option value="'+esc(c)+'"'+(filt.cat===c?' selected':'')+'>'+esc(c)+'</option>').join('')+'<option value="-"'+(filt.cat==='-'?' selected':'')+'>未分类</option></select>':'';
  const arch=filt.tab==='archived';
  const foot=arch?'<div class="list-foot">'+btn('返回全部订阅','sub-tab','all','quiet sm')+'</div>':narc?'<div class="list-foot">'+btn('查看已归档 '+narc+' 项','sub-tab','archived','quiet sm')+'</div>':'';
  return '<div class="board">'+hero+soonStrip(up)+'<aside class="side">'+calPage()+'</aside>'+
  '<div class="filters">'+(arch?'<div class="arch-h"><b>已归档</b><span>'+narc+' 项</span></div>':'<div class="tabs" role="group" aria-label="快速筛选">'+tabs.map(t=>'<button type="button" class="tab'+(filt.tab===t[0]?' on':'')+(t[0]==='over'&&t[2]?' alert':'')+'" data-act="sub-tab" data-id="'+t[0]+'" aria-pressed="'+(filt.tab===t[0])+'">'+t[1]+'<i>'+t[2]+'</i></button>').join('')+'</div>')+
  '<div class="toolbar'+(catSel?' has-cat':'')+'"><label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><input id="subQ" type="search" aria-label="搜索订阅" placeholder="搜索" value="'+esc(filt.q)+'"><kbd aria-hidden="true">/</kbd></label>'+
  catSel+'<select data-f="type"><option value="">全部类型</option>'+opt(TYPES,filt.type)+'</select>'+
  '<select data-f="mode"><option value="">全部方式</option>'+opt({auto:'自动扣款',manual:'手动续费'},filt.mode)+'</select>'+
  '<select data-f="sort">'+opt({due:'按到期',cat:'按分类',amount:'按金额',name:'按名称'},filt.sort)+'</select></div></div>'+
  '<div class="list subscription-cards">'+((list.length||bulkOn)?bulkTools(list.length):'')+(list.length?rows:
  '<div class="empty">'+EMPTY_SVG+'<h3>'+(arch?'没有已归档的订阅':db.subs.length?'没有符合条件的订阅':'还没有订阅')+'</h3>'+(arch?'':db.subs.length?btn('清除筛选','sub-clear'):btn('新建订阅','sub-new','','pri sm'))+'</div>')+foot+'</div></div>';
}
document.addEventListener('input',e=>{if(e.target.id==='subQ'){const p=e.target.selectionStart;clearBulk();filt.q=e.target.value;render();const q=$('#subQ');if(q){q.focus();try{q.setSelectionRange(p,p)}catch(_){}}}});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='bulkClearCategory')return syncBulkTools();
  if(t.matches?.('input[data-bulk-id]'))return pickBulk(t);
  if(t.dataset&&t.dataset.f&&t.closest('.toolbar')){clearBulk();filt[t.dataset.f]=t.value;render();return}
  if(t.id==='detCard'){
    const item=byId(ctx);if(!item)return;
    const selected=cardById(t.value), cardId=selected?.id||null;
    t.value=item.cardId||'';t.dispatchEvent(new Event('input',{bubbles:true}));
    if(cardId!==item.cardId)confirmDo(cardId?'关联卡片':'解绑关联卡',cardId?`将「${item.name}」关联到「${selected.name}」？`:`解除「${item.name}」与卡片的关联？`,()=>bind(item.id,cardId,()=>openSub(item.id)));
    return;
  }
  if(t.closest('#subForm')){readForm();if(t.name==='type'&&draft&&!draft.conversion&&draft.originalType==='trial'&&draft.type==='rec')prepareConversion(draft);
    const priceMoved=draft&&draft.id&&(['amount','currency'].includes(t.name))&&priceChanged(draft)!==!!$('#subForm [name=priceEff]');
    if(['type','preset','channel','remOn','mode','cancelOn'].includes(t.name)||priceMoved){showForm();if(t.type==='radio'||t.type==='checkbox')$('#subForm [name="'+t.name+'"]'+(t.type==='radio'?':checked':''))?.focus({preventScroll:true})}}
});
function cardState(s){if(!s.cardId)return'<span class="faint">未关联</span>';const c=cardById(s.cardId);return c?esc(c.name):'<span class="err">暂时无法读取关联卡</span>'}
function hostOf(u){try{return new URL(u).hostname.replace(/^www\./,'')}catch{return''}}
function openSub(id){
  const s=byId(id);if(!s){toast('订阅不存在或已删除');return}ctx=id;cardCur=null;
  const days=s.remind&&s.remind.on?s.remind.days.slice().sort((a,b)=>b-a):null;
  const rd=!days?'关闭':!days.length?'已开启（未设提醒点）':[days.some(d=>d>0)?'提前 '+days.filter(d=>d>0).join('、')+' 天':'',days.includes(0)?'当天':''].filter(Boolean).join('、');
  const cards='<select id="detCard" aria-label="关联卡"'+(!loaded.has('cards')?' disabled':'')+'><option value="">不关联</option>'+db.cards.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===s.cardId?' selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select>';
  const b=dueBits(s),live=isActive(s),cx=live&&cancelDeadline(s);
  const big=s.type==='life'?'永久有效':s.due?(()=>{const p=P(s.due);return (p.y!==P(today()).y?p.y+' 年 ':'')+p.m+' 月 '+p.d+' 日'})():'—';
  const wd=s.due&&s.type!=='life'?'周'+WD[new Date(utc(P(s.due).y,P(s.due).m-1,P(s.due).d)).getUTCDay()]:'';
  const label=s.type==='trial'?'试用结束':s.type==='once'?'到期日':s.type==='life'?'有效期':s.mode==='auto'?'下次自动扣款':'下次续费';
  const mode=s.type==='rec'?(s.mode==='auto'?'自动扣款':'手动续费'):TYPES[s.type];
  const cyc=s.type==='rec'?cycLabel(s.cycle):s.type==='trial'?'试用期':s.type==='once'?'一次性':'买断';
  const monthly=s.type==='rec'&&s.cycle&&!(s.cycle.unit==='month'&&(s.cycle.n||1)===1)?'月均 '+money(perMonth(s,true),s.currency):'';
  const rel=s.type==='life'&&live||b.rel==='—'?'':b.rel;
  /* 页头票根：这是什么、哪天、多少钱、现在什么状态 */
  const head='<div class="tk" data-tone="'+(live?(b.tone||'ok'):'off')+'">'+
    '<div class="tk-id"><span class="av svc-av">'+svcIcon(chosenIcon(s))+'</span><div class="tk-nm"><h2 id="modalTitle"></h2><p>'+esc([catOf(s),mode].filter(Boolean).join(' · '))+'</p></div></div>'+
    '<div class="tk-main"><div class="tk-when"><span class="tk-l">'+esc(live||s.type==='life'?label:'原定'+label)+'</span><b class="tk-d">'+esc(big)+(wd?'<small>'+wd+'</small>':'')+'</b>'+(rel?'<span class="tk-rel">'+esc(rel)+'</span>':'')+'</div>'+
    '<div class="tk-amt"><span class="tk-l">'+esc(cyc)+'</span><b>'+moneyHTML(s.amount,s.currency)+'</b>'+(monthly?'<small>'+esc(monthly)+'</small>':'')+'</div></div></div>';
  const cancelNote=cx?'<div class="note bad cancel-note"><b>准备取消</b>最晚 '+esc(dlabel(cx))+' 前去取消，否则 '+esc(shortDate(s.due))+' 会'+(s.mode==='auto'?'自动扣款':'到期续费')+'。'+(diff(today(),cx)<0?' 已过取消截止日。':'')+'</div>':'';
  const fact=(k,v)=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>';
  const facts='<dl class="dfacts">'+fact('付款渠道',esc(chLabel(s)||'未设置'))+fact('提醒',esc(rd))+
    (s.endDate?fact('结束日期',esc(dlabel(s.endDate))+'<small>最后一次可扣费</small>'):'')+
    (s.cardId&&!cardById(s.cardId)?fact('关联卡状态',cardState(s)):'')+
    '<div class="df-card"><dt>关联卡</dt><dd>'+cards+(s.cardId?btn('解绑','sub-unbind',s.id,'quiet sm'):'')+'</dd></div></dl>';
  const prices=(s.priceHistory||[]).slice().reverse().map(p=>'<li><span>'+esc(shortDate(p.effective).split(' · ')[0])+' 起</span><b>'+esc(money(p.old_amount,p.old_currency))+' → '+esc(money(p.new_amount,p.new_currency))+'</b></li>').join('');
  const hist=(s.history||[]).slice(-12).reverse().map(h=>'<li><span>'+esc(shortDate(h.from).split(' · ')[0])+' 这期<small>'+esc(h.at.slice(0,16))+' 登记 · 顺延至 '+esc(h.to)+'</small></span><b>'+(h.paid_amount!=null?esc(money(h.paid_amount,h.paid_currency||s.currency)):'<span class="faint">未填实付</span>')+'</b>'+(h.id?btn(h.paid_amount!=null?'修改':'填实付','sub-paid',s.id+'|'+h.id,'quiet sm'):'')+'</li>').join('');
  const paid=paidSummary(s);
  const rec=paid||hist||prices?'<section class="drec">'+(paid||hist?'<h3>续费记录</h3>'+paid+(hist?'<ul class="dlist">'+hist+'</ul>':''):'')+(prices?'<h3>价格变化</h3><ul class="dlist">'+prices+'</ul>':'')+'</section>':'';
  const more=[];
  if(live&&s.type!=='life')more.push(s.cancelPlanned?btn('撤销取消计划','sub-uncancel',s.id,'quiet sm'):btn('准备取消','sub-cancel',s.id,'quiet sm'));
  if(live)more.push(btn('暂停','sub-pause',s.id,'quiet sm'));
  if(s.status!=='archived')more.push(btn('归档','sub-archive',s.id,'quiet sm'));
  more.push(btn('复制为新订阅','sub-copy',s.id,'quiet sm'));
  const body='<div class="dsub">'+cancelNote+facts+(s.note?'<p class="dnote">'+esc(s.note)+'</p>':'')+rec+
    '<div class="dmore">'+more.join('')+'<span class="sp"></span>'+btn('删除','sub-del',s.id,'quiet danger sm')+'</div></div>';
  /* 页脚只放要做的事：一个主操作（绿色），编辑在左 */
  const pri=!live?btn('恢复','sub-resume',s.id,'pri'):s.type==='rec'&&s.mode==='manual'&&s.due?btn('记录续费','sub-renew',s.id+'|'+s.due,'pri'):s.type==='trial'?btn('转为订阅','sub-convert',s.id,'pri'):'';
  const link=s.manageUrl?'<a class="btn ghost mlink" href="'+esc(s.manageUrl)+'" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg><span>去 '+esc(hostOf(s.manageUrl))+' 管理</span></a>':'';
  modal(s.name,body,pri?btn('编辑','sub-edit',s.id,'ghost')+'<span class="sp"></span>'+link+pri:'<span class="sp"></span>'+link+btn('编辑','sub-edit',s.id,'pri'),{kind:'sub',head});
}
const paidFields=(cur,amount='')=>'<div class="cx-row"><label class="f"><span>实付金额（可空）</span><input id="cxAmt" inputmode="decimal" maxlength="40" autocomplete="off" placeholder="不填只记日期" value="'+esc(amount)+'"></label><label class="f cx-cur"><span>币种</span><input id="cxCur" maxlength="3" autocomplete="off" value="'+esc(cur)+'"></label></div>';
function readPaid(){
  const a=$('#cxAmt')?.value.trim()||'',c=($('#cxCur')?.value||'').trim().toUpperCase();
  if(a&&!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(a))throw inputError('实付金额须是非负数，例如 99 或 12.50。');
  if(a&&!/^[A-Z]{3}$/.test(c))throw inputError('币种需为 3 位字母代码。');
  return a?{paid_amount:a,paid_currency:c}:{};
}
function renewSub(id,expectedDue){
  const item=byId(id);
  if(!item||item.type!=='rec'||item.mode!=='manual'||!item.cycle||!usableDate(expectedDue)||!isActive(item)){toast('该项不支持手动续期，请刷新后核对。');return}
  const exp=expectedDue, next=addPeriod(exp,item.cycle,item.anchor);
  const ending=item.endDate&&usableDate(next)&&next>item.endDate;
  confirmDo('记录续费',`${item.name}：${exp} 这一期已续费，到期日顺延${usableDate(next)?`到 ${next}`:'一期'}。${ending?'这是结束日期前的最后一期，登记后自动归档。':''}只记录，不会发起付款。`,async()=>{
    const paid=readPaid();
    const changed=updatedSub(await api(`subscriptions/${id}/renew`,'POST',{expected_due:exp,...paid}));
    for(const line of tgMsg?.items||[])if(line.id===id&&line.due===exp)line.done=true;
    render();
    if(ctx===id&&$('#mLayer').classList.contains('show')&&!draft)openSub(id);
    toast(changed.status==='archived'?'已登记，订阅已到结束日期并归档':'已顺延至 '+changed.due);
  },true,undefined,paidFields(item.currency));
}
function patchSub(id,data,done){return async()=>{updatedSub(await api(`subscriptions/${id}`,'PUT',data));render();if(ctx===id&&$('#mLayer').classList.contains('show')&&!draft)openSub(id);toast(done)}}
function statusAction(a,id){
  const s=byId(id);if(!s)return toast('订阅不存在');
  if(a==='sub-pause')return confirmDo('暂停订阅',`暂停「${s.name}」？暂停期间不计入每月支出、日历预计和提醒，也不会自动顺延。之后可随时恢复。`,patchSub(id,{status:'paused'},'已暂停'),true);
  if(a==='sub-archive')return confirmDo('归档订阅',`归档「${s.name}」？它会从清单移到「已归档」，不再计入支出和提醒，续费记录保留。`,patchSub(id,{status:'archived'},'已归档'),true);
  if(a==='sub-uncancel')return confirmDo('撤销取消计划',`不再提醒取消「${s.name}」？`,patchSub(id,{cancel_planned:false},'已撤销取消计划'),true);
  if(a==='sub-cancel'){
    const def=s.due&&usableDate(s.due)?addDays(s.due,-1):today();
    return confirmDo('准备取消',`标记「${s.name}」准备取消。续簿会在最晚取消日前 3 天、1 天和当天通过 Telegram 提醒；你仍需自己去服务商取消。`,async()=>{
      const v=$('#cxDate').value;if(v&&!validDate(v))throw inputError('请选择有效的日期。');
      await patchSub(id,{cancel_planned:true,cancel_by:v||null},'已标记准备取消')();
    },true,undefined,'<label class="f"><span>最晚取消日（不填则按扣费前一天）</span><input id="cxDate" type="date" value="'+esc(def)+'"></label>');
  }
  if(a==='sub-resume'){
    if(s.type==='life')return confirmDo('恢复',`恢复「${s.name}」？`,patchSub(id,{status:'active'},'已恢复'),true);
    const def=s.due&&s.due>=today()?s.due:today();
    return confirmDo('恢复订阅',`恢复「${s.name}」。请确认下一次到期日，之后的预计和提醒都按它计算。`,async()=>{
      const v=$('#cxDate').value;if(!validDate(v))throw inputError('请选择下一次到期日。');
      const data={status:'active',due:v};if(s.endDate&&v>s.endDate)data.end_date=null;
      await patchSub(id,data,'已恢复')();
    },true,undefined,'<label class="f"><span>下一次到期日</span><input id="cxDate" type="date" value="'+esc(def)+'"></label>'+(s.endDate?'<p class="hint">原结束日期 '+esc(s.endDate)+'；若新到期日晚于它，将清除结束日期。</p>':''));
  }
}
function editPaid(arg){
  const [sid,hid]=arg.split('|'),s=byId(sid),h=s?.history.find(x=>String(x.id)===hid);if(!h)return toast('续费记录不存在');
  confirmDo('填写实付金额',`「${s.name}」${h.from} 这一期实际付了多少？清空则只保留日期。`,async()=>{
    const paid=readPaid();
    updatedSub(await api(`subscriptions/${sid}/history/${hid}`,'PUT',{paid_amount:paid.paid_amount??null,paid_currency:paid.paid_currency??null}));
    render();if(ctx===sid&&$('#mLayer').classList.contains('show'))openSub(sid);toast('已保存实付');
  },true,undefined,paidFields(h.paid_currency||s.currency,h.paid_amount??''));
}
function presetOf(c){if(!c)return'm1';const k=Object.keys(PRE).find(k=>PRE[k].u===c.unit&&PRE[k].n===c.n);return k||(c.unit==='year'?'multi':'custom')}
function toDraft(s){
  const c=s&&s.cycle;
  return s?{icon:s.icon?structuredClone(s.icon):null,id:s.id,type:s.type,originalType:s.type,name:s.name,amount:String(s.amount),currency:s.currency,due:s.due||'',origDue:s.due,anchor:s.anchor,preset:presetOf(c),cn:c?String(c.n):'2',cu:c?c.unit:'month',mode:s.mode||'manual',channel:s.channel||'',channelCustom:s.channelCustom||'',cardId:s.cardId||'',remOn:!!(s.remind&&s.remind.on),days:(s.remind&&s.remind.days||[]).slice(),note:s.note||'',
      category:s.category||'',manageUrl:s.manageUrl||'',endDate:s.endDate||'',cancelOn:!!s.cancelPlanned,cancelBy:s.cancelBy||'',priceEff:today(),origAmount:String(s.amount),origCurrency:s.currency}
  :{icon:null,id:null,type:'rec',name:'',amount:'',currency:'CNY',due:addDays(today(),30),preset:'m1',cn:'2',cu:'month',mode:'manual',channel:'',channelCustom:'',cardId:'',remOn:true,days:db.defaults.slice(),note:'',category:'',manageUrl:'',endDate:'',cancelOn:false,cancelBy:'',priceEff:today()};
}
const priceChanged=d=>!!d.id&&d.type===d.originalType&&(String(d.amount).trim()!==d.origAmount||String(d.currency||'').trim().toUpperCase()!==d.origCurrency);
function readForm(){const f=$('#subForm');if(!f||!draft)return;const g=n=>f.elements[n]?f.elements[n].value:draft[n];
  for(const n of['type','name','amount','currency','due','preset','cn','cu','mode','channel','channelCustom','cardId','note','category','manageUrl','endDate','cancelBy','priceEff'])draft[n]=g(n);
  draft.currency=String(draft.currency||'').trim().toUpperCase();
  if(f.elements.extraDays)draft.extraDays=f.elements.extraDays.value;
  if(f.elements.remOn)draft.remOn=f.elements.remOn.checked;
  if(f.elements.cancelOn)draft.cancelOn=f.elements.cancelOn.checked;
  if(f.querySelector('[name=rd]'))draft.days=[...f.querySelectorAll('[name=rd]:checked')].map(x=>+x.value);
}
function showForm(err){
  const d=draft,o=(m,v)=>Object.keys(m).map(k=>'<option value="'+esc(k)+'"'+(k===v?' selected':'')+'>'+esc(typeof m[k]==='string'?m[k]:m[k].l)+'</option>').join('');
  const fld=(l,h,full)=>'<label class="f'+(full?' full':'')+'"><span>'+l+'</span>'+h+'</label>';
  const inp=(n,t,extra)=>'<input name="'+n+'" type="'+t+'" value="'+esc(d[n])+'" '+(extra||'')+'>';
  /* 少量互斥选项用分段单选：同名 radio，readForm 仍按 elements[name].value 读取 */
  const seg=(n,m,v,l,full)=>'<div class="f'+(full?' full':'')+'"><span id="seg-'+n+'">'+l+'</span><div class="seg" role="radiogroup" aria-labelledby="seg-'+n+'">'+
    Object.keys(m).map(k=>'<label><input type="radio" name="'+n+'" value="'+esc(k)+'"'+(k===v?' checked':'')+'><span>'+esc(m[k])+'</span></label>').join('')+'</div></div>';
  const sec=(t,inner)=>'<section class="ed-sec"><h3>'+t+'</h3><div class="ed-fields">'+inner+'</div></section>';
  let h='<form id="subForm" class="ed" novalidate><div id="subErr" class="note bad" role="alert"'+(err?'':' hidden')+'>'+esc(err||'')+'</div>'+
   '<div class="ed-id"><button type="button" class="ed-av" data-ed-icon aria-label="更换图标" title="更换图标"><span class="av svc-av" id="edIconPrev">'+svcIcon(d.icon||{type:'builtin',key:'other'})+'</span></button>'+
   '<label class="f ed-name"><span>名称</span>'+inp('name','text','maxlength="80" required placeholder="如 ChatGPT Plus"')+'</label></div>'+
   (()=>{const content=suggestionUI(suggestedKeys(d.name,d.icon));return '<div id="svc-suggestion"'+(content?'':' hidden')+'>'+content+'</div>'})()+
   seg('type',TYPES,d.type,'类型',1);
  let money=fld('金额',inp('amount','text','maxlength="256" inputmode="decimal" placeholder="0.00"'))+fld('币种',inp('currency','text','maxlength="3" list="subCur"')+'<datalist id="subCur"><option>CNY<option>USD<option>EUR<option>JPY<option>HKD<option>GBP</datalist>');
  if(priceChanged(d))money+=fld('新价格从哪天起生效',inp('priceEff','date','data-optional="" data-empty="今天"'))+'<div class="hint fhint">记为调价：'+esc(d.origCurrency+' '+d.origAmount)+' → '+esc((d.currency||'')+' '+String(d.amount).trim())+'</div>';
  if(d.type!=='life')money+=fld(d.type==='trial'?'试用结束日':d.type==='once'?'日期':'下次到期',inp('due','date'));
  if(d.type==='rec'){
    money+=fld('周期','<select name="preset">'+o(PRE,d.preset)+'</select>');
    if(d.preset==='multi')money+=fld('每 N 年',inp('cn','number','min="2" max="99" step="1"'));
    if(d.preset==='custom')money+=fld('每 N',inp('cn','number','min="1" max="999" step="1"'))+fld('单位','<select name="cu">'+o({day:'天',week:'周',month:'月',year:'年'},d.cu)+'</select>');
    money+=seg('mode',{manual:'手动续费',auto:'自动扣款'},d.mode,'续费方式');
    money+=fld('结束日期（可空）',inp('endDate','date','data-optional="" data-empty="不限，一直续"'));
    if(validDate(d.due)&&isEnd(d.due)&&P(d.due).d<31&&['m1','m3','m6','y1','multi'].includes(d.preset)||d.preset==='custom'&&d.cu!=='day'&&d.cu!=='week'&&validDate(d.due)&&isEnd(d.due))money+='<div class="hint full">按每月最后一天顺延</div>';
  }
  h+=sec(d.type==='life'?'价格':'价格与日期',money);
  const catList=[...new Set([...categories(),...CAT_PRESETS])];
  let pay=fld('分类','<input name="category" maxlength="24" list="subCat" placeholder="AI、影音…" value="'+esc(d.category)+'"><datalist id="subCat">'+catList.map(c=>'<option value="'+esc(c)+'">').join('')+'</datalist>');
  pay+=fld('付款渠道','<select name="channel">'+o(CH,d.channel)+'</select>');
  if(d.channel==='custom')pay+=fld('自定义渠道',inp('channelCustom','text',''));
  const miss=d.cardId&&!cardById(d.cardId);
  pay+=fld('关联卡（可空）','<select name="cardId"'+(!loaded.has('cards')?' disabled':'')+'><option value="">不关联</option>'+db.cards.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===d.cardId?' selected':'')+'>'+esc(c.name)+'</option>').join('')+(miss?'<option value="'+esc(d.cardId)+'" selected>（暂不可用）</option>':'')+'</select>'+(miss?'<span class="err">当前卡片无法读取；原关联不会自动清除</span>':''));
  pay+=fld('管理链接','<input name="manageUrl" type="url" inputmode="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="https://" value="'+esc(d.manageUrl)+'">',1);
  h+=sec('付款',pay);
  if(d.type!=='life'){
    const opts=[0,1,7];
    let rem='<div class="f full"><label class="sw"><input type="checkbox" name="remOn"'+(d.remOn?' checked':'')+'><span>到期前提醒我</span></label>'+
     (d.remOn?'<div class="ed-days">'+opts.map(n=>'<label class="dchip"><input type="checkbox" name="rd" value="'+n+'"'+(d.days.includes(n)?' checked':'')+'><span>'+(n?'提前 '+n+' 天':'当天')+'</span></label>').join('')+'</div>':'')+'</div>';
    if(d.remOn)rem+=fld('其他提前天数','<input name=extraDays placeholder="如 3,14,30" value="'+esc(d.extraDays??d.days.filter(n=>![0,1,7].includes(n)).join(','))+'">',1);
    rem+='<div class="f full cancel-f"><label class="sw"><input type="checkbox" name="cancelOn"'+(d.cancelOn?' checked':'')+'><span>准备取消（到期前提醒我去取消）</span></label></div>';
    if(d.cancelOn)rem+=fld('最晚取消日（可空）',inp('cancelBy','date','data-optional="" data-empty="扣费前一天"'));
    h+=sec('提醒',rem);
  }
  h+=sec('图标与备注','<details class="ed-icons full" id="edIcons"'+(d.iconOpen?' open':'')+'><summary><span>更换图标</span><small>图标库、上传或网址</small></summary>'+iconPickerHTML(d)+'</details>'+
    fld('备注','<textarea name="note" maxlength="300" rows="2" placeholder="可空">'+esc(d.note)+'</textarea>',1))+'</form>';
  modal(d.id?'编辑订阅':'新建订阅',h,'<span class="sp"></span>'+btn('取消','sub-close','','ghost')+'<button type="submit" form="subForm" class="btn pri"'+(d.uncertain?' disabled':'')+'>保存</button>',{kind:'sub-edit'});
}
document.addEventListener('click',e=>{
  const av=e.target.closest?.('#subForm [data-ed-icon]');if(!av||!draft)return;
  const det=$('#edIcons');if(!det)return;det.open=true;draft.iconOpen=true;det.scrollIntoView({block:'start',behavior:'smooth'});
});
document.addEventListener('toggle',e=>{if(e.target.id==='edIcons'&&draft)draft.iconOpen=e.target.open},true);
function payloadFor(d,validate=false){
  const bad=text=>{throw new Error(text)};
  const name=String(d.name||'').trim(), amount=String(d.amount).trim(), currency=d.currency;
  if(validate&&(!name||!Object.hasOwn(apiKinds,d.type)))bad('请填写名称并选择类型。');
  if(validate&&(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amount)||amount.length>256))bad('金额必须是非负十进制数，例如 12.50 或 0。');
  if(validate&&!/^[A-Z]{3}$/.test(currency))bad('币种需为 3 位字母代码，如 CNY。');
  const due=d.type==='life'?null:d.due;
  if(validate&&d.type!=='life'&&!validDate(due)&&!(due===d.origDue&&usableDate(due)&&d.type===d.originalType))bad('请选择有效的日期。');
  const custom=d.preset==='multi'||d.preset==='custom';
  const period=custom?(d.preset==='multi'?'year':d.cu):PRE[d.preset]?.u;
  const interval=custom?Number(d.cn):PRE[d.preset]?.n;
  if(validate&&d.type==='rec'&&(!['day','week','month','year'].includes(period)||!Number.isSafeInteger(interval)||interval<1||(d.preset==='multi'&&interval<2)))bad('请选择有效周期并填写正整数。');
  const payment_method=d.channel==='custom'?String(d.channelCustom).trim():d.channel?CH[d.channel]||'':'';
  if(validate&&d.channel==='custom'&&!payment_method)bad('请填写自定义渠道名称。');
  let reminders=[];
  if(d.type!=='life'&&d.remOn){
    const more=String(d.extraDays??d.days.filter(n=>![0,1,7].includes(n)).join(',')).trim();
    if(validate&&more&&!/^\d+(?:\s*[,，]\s*\d+)*$/.test(more))bad('提醒天数请填非负整数，以逗号分隔。');
    reminders=[...new Set([...d.days.filter(n=>[0,1,7].includes(n)),...(more?more.split(/[,，]/).map(Number):[])])].sort((a,b)=>b-a);
    if(validate&&!reminders.every(Number.isSafeInteger))bad('无效的提醒天数。');
  }
  const end_date=d.type==='rec'&&d.endDate?d.endDate:null;
  if(validate&&end_date&&(!validDate(end_date)||(validDate(due)&&end_date<due)))bad('结束日期需是有效日期，且不早于下次到期日。');
  const manage_url=String(d.manageUrl||'').trim()||null;
  if(validate&&manage_url&&(!/^https?:\/\/[^\s/]+/i.test(manage_url)||/^https?:\/\/[^/]*@/i.test(manage_url)))bad('管理链接需以 http:// 或 https:// 开头，且不要包含账号密码。');
  const cancel_planned=d.type!=='life'&&!!d.cancelOn, cancel_by=cancel_planned&&d.cancelBy?d.cancelBy:null;
  if(validate&&cancel_by&&!validDate(cancel_by))bad('请选择有效的最晚取消日。');
  const category=String(d.category||'').trim();
  if(validate&&category.length>24)bad('分类不能超过 24 个字。');
  return {kind:apiKinds[d.type],name,amount,currency,due,
    ...(d.type==='rec'?{period,interval,mode:d.mode||'manual'}:{}),payment_method,card_id:d.cardId?Number(d.cardId):null,reminders,note:d.note,icon:d.icon,
    category,manage_url,end_date,cancel_planned,cancel_by};
}
/* 复制：只带走配置（不含续费/价格记录、不含上传图标），以新建方式保存 */
function openCopy(item){
  const d=toDraft(item);
  Object.assign(d,{id:null,originalType:undefined,origDue:undefined,name:item.name+' 副本',cancelOn:false,cancelBy:''});
  if(d.icon&&d.icon.type!=='builtin'&&!(d.icon.type==='url'&&/^https?:/i.test(d.icon.src||'')))d.icon=null;
  if(d.type!=='life'&&!validDate(d.due))d.due=addDays(today(),30);
  draft=d;draft.baseline=payloadFor(toDraft(null));showForm();
}
function openEditor(item,convert=false){
  draft=toDraft(item);draft.baseline=payloadFor(draft);
  if(convert)prepareConversion(draft);
  showForm();
}
function prepareConversion(d){
  Object.assign(d,{type:'rec',preset:'m1',amount:'',due:'',mode:'manual',conversion:true});
  toast('请填写正式订阅的金额、到期日，并核对周期和续费方式。');
}
function editorError(id,text){const el=$('#'+id);if(el){el.textContent=text;el.hidden=false;el.scrollIntoView({block:'nearest'})}else toast(text)}
function duplicateName(value){
  const text=value.normalize('NFKC').toLowerCase();
  const exact=text.replace(/[^\p{L}\p{N}]+/gu,'');
  // Strip common billing and plan suffixes, not arbitrary shared brand words.
  const words=text.replace(/(?:按月|按年|月付|年付|月度|年度|包月|包年|每月|每年)/gu,' ')
    .replace(/(?:会员|订阅|(?:家庭|个人|团队|专业|标准|高级)(?:版|套餐))(?=[\s\p{P}]*$)/u,' ')
    .match(/[\p{L}\p{N}]+/gu)||[];
  while(words.length>1&&/^(?:monthly|annual|yearly|month|year|free|plus|pro|max|premium|basic|standard|starter|team|personal|individual|family|business|enterprise|plan|subscription|per)$/.test(words.at(-1)))words.pop();
  return {exact,core:words.join(''),words,domains:text.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/g)||[]};
}
function oneNameEdit(a,b){
  a=Array.from(a);b=Array.from(b);
  if(a.length>b.length)[a,b]=[b,a];
  if(a.length<5||b.length-a.length>1)return false;
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  return a.slice(i+(a.length===b.length?1:0)).join('')===b.slice(i+1).join('');
}
function possibleDuplicates(data){
  const name=duplicateName(data.name),host=hostOf(data.manage_url),iconKey=icon=>icon?.type==='builtin'&&/^(brand|lib)-/.test(icon.key)?icon.key.replace(/^(brand|lib)-/,''):'';
  const icon=iconKey(data.icon);
  return db.subs.filter(s=>{
    const other=duplicateName(s.name);
    if(name.domains.length&&other.domains.length&&!name.domains.some(d=>other.domains.includes(d)))return false;
    if(name.exact&&name.exact===other.exact)return true;
    if(Array.from(name.core).length>=2&&name.core===other.core)return true;
    // Shared hosts/icons alone are not evidence: distinct services and domains
    // can all sit under one provider. Require similar names as well.
    if(!(host&&host===hostOf(s.manageUrl))&&!(icon&&icon===iconKey(s.icon)))return false;
    if(name.words.length===1&&other.words.length===1&&oneNameEdit(name.core,other.core))return true;
    const [shorter,longer]=[name.words,other.words].sort((a,b)=>a.length-b.length);
    const tail=longer.slice(shorter.length).join(' ');
    return !!shorter.length&&shorter.every((w,i)=>w===longer[i])&&/^(?:account\b|账号|账户)/u.test(tail);
  });
}
function duplicatePreview(items){
  return '<ul class="sub-dupes" aria-label="可能重复的订阅" tabindex="0">'+items.map(s=>
    `<li><b>${esc(s.name)}</b><span>${esc(s.currency+' '+s.amount)} · ${esc(s.type==='rec'?cycLabel(s.cycle):TYPES[s.type])}${s.status==='active'?'':' · '+esc(STATUS_LABEL[s.status])}</span></li>`).join('')+'</ul>';
}
function saveForm(){
  readForm();const d=draft;if(!d||pending||d.uncertain)return;
  let data;
  try{data=payloadFor(d,true)}catch(e){return editorError('subErr',e.message)}
  const convert=d.originalType==='trial'&&d.type==='rec';
  const required=convert?['amount','period','interval','mode','due']:[];
  // Compare with the values at editor-open, not the freshly reloaded row. Never undo a concurrent worker renewal.
  const update=d.id?Object.fromEntries(Object.entries(data).filter(([k,v])=>required.includes(k)||!same(v,d.baseline[k]))):{...data};
  if(!d.id&&update.icon===null)delete update.icon;
  if(update.icon?.src?.startsWith('/'))delete update.icon;
  if(d.id&&!Object.keys(update).length){draft=null;return closeModal()}
  if(d.id&&('amount' in update||'currency' in update)&&priceChanged(d)){
    if(d.priceEff&&!validDate(d.priceEff))return editorError('subErr','请选择有效的生效日期。');
    update.price_effective=d.priceEff||today();
  }
  const dupes=d.id?[]:possibleDuplicates(data);
  const duplicate=dupes.length>0;
  confirmDo(duplicate?'可能重复的订阅':d.id?'确认保存修改':'确认新建订阅',duplicate?
    `已记录 ${dupes.length} 项与「${data.name}」可能是同一服务的项目。若是不同账号或账期，可以继续新建。`:`保存「${data.name}」？`,async()=>{
    const item=updatedSub(await api(d.id?`subscriptions/${d.id}`:'subscriptions',d.id?'PUT':'POST',update));
    draft=null;render();openSub(item.id);toast('已保存');
  },false,error=>{
    if(!d.id&&uncertain(error)){
      d.uncertain=true;showForm(error.message+' 请先关闭编辑并重新读取列表，核对是否已新增。');void refreshData();return true;
    }
    return false;
  },duplicate?duplicatePreview(dupes):'',duplicate?{ok:'仍然新建',cancel:'返回编辑'}:undefined);
}
function subAction(a,id,el){
  switch(a){
    case'sub-tab':clearBulk();filt.tab=id||'all';render();return true;
    case'sub-clear':clearBulk();Object.assign(filt,{tab:'all',q:'',type:'',mode:'',cat:''});render();return true;
    case'sub-bulk-toggle':clearBulk();bulkOn=!bulkOn;render();$('[data-act="sub-bulk-toggle"]')?.focus({preventScroll:true});return true;
    case'sub-bulk':if(!el.disabled)confirmBulk(id);return true;
    case'sub-new':openEditor(null);return true;
    case'sub-open':openSub(id);return true;
    case'sub-edit':{const s=byId(id);if(!s){toast('订阅不存在');return true}openEditor(s);return true}
    case'sub-copy':{const s=byId(id);if(!s){toast('订阅不存在');return true}openCopy(s);return true}
    case'sub-convert':{const s=byId(id);if(!s||s.type!=='trial')return true;openEditor(s,true);return true}
    case'sub-close':requestClose();return true;
    case'sub-renew':{const [sid,due]=id.split('|');renewSub(sid,due);return true}
    case'sub-pause':case'sub-archive':case'sub-resume':case'sub-cancel':case'sub-uncancel':statusAction(a,id);return true;
    case'sub-paid':editPaid(id);return true;
    case'sub-unbind':{const s=byId(id);if(!s)return true;confirmDo('解绑关联卡','确定解除「'+s.name+'」与卡片的关联吗？',()=>bind(id,null,()=>openSub(id)),true);return true}
    case'sub-del':{const s=byId(id);if(!s)return true;confirmDo('删除订阅','确定删除「'+s.name+'」？此操作不可撤销。不想再用但要保留记录，可以改用「归档」。',async()=>{await api(`subscriptions/${id}`,'DELETE');++readSeq;db.subs=db.subs.filter(x=>x.id!==id);ctx=null;draft=null;closeModal();render();toast('已删除')},true);return true}
  }
  return false;
}


/* ================= 支出统计：未来 12 个月 · 支出构成 · 预算 ================= */
let statCur=null,statDim='category',statMonth=null,statAll=false,statMonthPicked=false,statPick='';
const ymAdd=(ym,k)=>{const p=P(ym+'-01'),t=p.y*12+p.m-1+k;return F(Math.floor(t/12),t%12+1,1).slice(0,7)};
const ymLabel=ym=>{const p=P(ym+'-01'),ty=P(today()).y;return (p.y!==ty?p.y+' 年 ':'')+p.m+' 月'};
/* 某月仍需支付的项目：到期与预计，不含已登记的续费；只计启用中的项目 */
function payable(ym){
  const out=[],now=today();
  for(const evs of eventsForMonth(ym).values())for(const e of evs){
    if(e.paid||!isActive(e.s))continue;
    if(ym===now.slice(0,7)&&e.day<now&&!(e.s.type==='rec'&&e.s.mode==='manual'))continue;
    const quote=priceAt(e.s,e.day),a=quote.amount;if(!Number.isFinite(a)||a<=0)continue;
    out.push({s:e.s,day:e.day,amount:a,currency:quote.currency,projected:e.projected});
  }
  return out.sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:0);
}
function statCurrencies(){
  const set=new Set();
  for(const s of db.subs)if(isActive(s)&&(s.type==='rec'||s.due))set.add(s.currency);
  for(const b of db.budgets)set.add(b.currency);
  return [...set].sort();
}
function statsView(){const html=statMode==='actual'?actualStatsView():forecastStatsView();if(statCur==='ALL'&&!fxData&&!fxBusy)queueMicrotask(()=>void loadFX());return html}
function forecastStatsView(){
  const codes=statCurrencies();
  statPick='';
  if(!codes.length)return '<section class="scard"><div class="empty">'+EMPTY_SVG+'<h3>还没有可统计的订阅</h3>'+btn('新建订阅','sub-new','','pri sm')+'</div></section>';
  if(statCur!=='ALL'&&!codes.includes(statCur))statCur=codes.length>1?'ALL':codes[0];
  if(statCur==='ALL'&&codes.length<2)statCur=codes[0];
  const code=statCur==='ALL'?fxTarget():statCur,start=today().slice(0,7),missing=new Set();
  const pick=x=>{const v=statAmount(x.amount,x.currency,code);if(v==null){if(statCur==='ALL')missing.add(x.currency);return null}return {...x,value:v}};
  const months=Array.from({length:12},(_,i)=>{const ym=ymAdd(start,i),items=payable(ym).map(pick).filter(Boolean);return{ym,items,total:items.reduce((t,x)=>t+x.value,0)}});
  const max=Math.max(...months.map(m=>m.total)),peak=months.find(m=>m.total===max&&max>0);
  const sum12=months.reduce((t,m)=>t+m.total,0);
  if(!statMonthPicked||!months.some(m=>m.ym===statMonth))statMonth=(peak||months[0]).ym;
  const sel=months.find(m=>m.ym===statMonth);
  const approx=statCur==='ALL'?'<span class="fx-approx">≈</span>':'';
  const bars=months.map(m=>{const h=max>0?Math.max(m.total>0?4:0,m.total/max*100):0;return '<button type="button" class="bar'+(m.ym===statMonth?' on':'')+(peak&&m.ym===peak.ym?' peak':'')+'" data-act="stat-month" data-id="'+m.ym+'" aria-pressed="'+(m.ym===statMonth)+'" aria-label="'+esc(ymLabel(m.ym)+' 预计 '+money(m.total,code))+'"><span class="bar-v">'+(m.total>0?esc(compact(m.total)):'')+'</span><span class="bar-c"><i style="height:'+h.toFixed(1)+'%"></i></span><span class="bar-l">'+P(m.ym+'-01').m+'月</span></button>'}).join('');
  const selList=sel.items.length?'<ul class="mlist">'+sel.items.map(x=>'<li><button type="button" data-act="sub-open" data-id="'+esc(x.s.id)+'"><span class="av svc-av">'+svcIcon(chosenIcon(x.s))+'</span><span class="mlist-m"><b>'+esc(x.s.name)+'</b><small>'+esc(shortDate(x.day))+(x.projected?' · 预计':'')+'</small></span><span class="num">'+(x.currency!==code?'≈ ':'')+esc(moneyParts(x.value,code).num)+'</span></button></li>').join('')+'</ul>':'<p class="mc-empty">这个月没有要付的</p>';
  const flat=peak&&months.every(m=>Math.abs(m.total-max)<0.005);
  const forecast='<section class="scard s-forecast"><header class="scard-h"><div><h2>未来 12 个月</h2><p>'+(flat?'每月 '+moneyHTML(max,code):peak?'最高 <b>'+esc(ymLabel(peak.ym))+'</b> '+moneyHTML(peak.total,code):'没有要付的项目')+'</p></div><div class="scard-t"><span>12 个月合计</span><b>'+approx+moneyHTML(sum12,code)+'</b></div></header>'+
    '<div class="bars" role="group" aria-label="每月预计应付">'+bars+'</div>'+
    '<div class="msel"><div class="msel-h"><b>'+esc(ymLabel(sel.ym))+'</b><span>'+sel.items.length+' 笔 · '+moneyHTML(sel.total,code)+'</span></div>'+selList+'</div>'+fxGap(missing)+'</section>';
  // 支出构成：启用中的周期订阅折算到每月
  const groups=new Map(),ranked=[];let total=0;
  for(const s of db.subs){const raw=perMonth(s);if(!raw)continue;const v=statAmount(raw,s.currency,code);if(v==null)continue;total+=v;ranked.push({s,v});
    const key=statDim==='category'?(catOf(s)||'未分类'):statDim==='card'?(cardName(s.cardId)||'未绑卡'):(chLabel(s)||'未设置');
    const g=groups.get(key)||{key,v:0,n:0};g.v+=v;g.n++;groups.set(key,g)}
  const sorted=[...groups.values()].sort((a,b)=>b.v-a.v),shown=statAll?sorted:sorted.slice(0,6);
  const dims={category:'分类',card:'银行卡',channel:'付款方式'};
  const comp='<section class="scard s-comp"><header class="scard-h"><div><h2>支出构成</h2><p>每月 '+approx+moneyHTML(total,code)+'</p></div><div class="seg-pick" role="group" aria-label="分组方式">'+Object.entries(dims).map(([k,v])=>'<button type="button" data-act="stat-dim" data-id="'+k+'" aria-pressed="'+(k===statDim)+'">'+v+'</button>').join('')+'</div></header>'+
    (sorted.length?'<ul class="hbars">'+shown.map((g,i)=>{const pct=total>0?g.v/total*100:0;return '<li class="'+(/^未/.test(g.key)?'is-none':'')+'" style="--k:'+i+'"><div class="hb-t"><span>'+esc(g.key)+'<small>'+g.n+' 项</small></span><b>'+esc(moneyParts(g.v,code).num)+'<em>'+pct.toFixed(0)+'%</em></b></div><span class="hb-bar"><i style="width:'+pct.toFixed(1)+'%"></i></span></li>'}).join('')+'</ul>'+(sorted.length>6?btn(statAll?'收起':'全部 '+sorted.length+' 项','stat-all','','quiet sm'):'')
    :'<p class="mc-empty">没有启用中的周期订阅</p>')+'</section>';
  // 月均最高 + 已停用省下的
  ranked.sort((a,b)=>b.v-a.v);
  const off=Object.create(null);let noff=0;
  for(const s of db.subs){if(isActive(s))continue;const raw=perMonth(s,true);if(!raw)continue;const v=statAmount(raw,s.currency,code);if(v==null)continue;off[code]=(off[code]||0)+v;noff++}
  const top='<section class="scard s-top"><header class="scard-h"><div><h2>月均最高</h2>'+(noff?'<p>已停用 '+noff+' 项，每月少花 '+approx+moneyHTML(off[code],code)+'</p>':'')+'</div></header>'+
    (ranked.length?'<ol class="rank">'+ranked.slice(0,5).map((x,i)=>'<li><button type="button" data-act="sub-open" data-id="'+esc(x.s.id)+'"><span class="rank-n">'+(i+1)+'</span><span class="av svc-av">'+svcIcon(chosenIcon(x.s))+'</span><span class="mlist-m"><b>'+esc(x.s.name)+'</b><small>'+esc(cycLabel(x.s.cycle))+' '+esc(money(x.s.amount,x.s.currency))+'</small></span><span class="num">'+(x.s.currency!==code?'≈ ':'')+esc(moneyParts(x.v,code).num)+'</span></button></li>').join('')+'</ol>':'<p class="mc-empty">没有启用中的周期订阅</p>')+'</section>';
  // 预算（按币种分别比较）
  const plan=monthPlan(start);
  const bcodes=[...new Set([...db.budgets.map(b=>b.currency),...codes])].sort();
  const brows=bcodes.map(c=>{const b=db.budgets.find(x=>x.currency===c),used=plan[c]||0;
    if(!b)return '<li class="bud is-unset"><div class="bud-h"><b>'+esc(c)+'</b><span>本月 '+esc(moneyParts(used,c).num)+' · 未设预算</span></div></li>';
    const cap=Number(b.amount),left=cap-used,pct=cap>0?Math.min(100,used/cap*100):100;
    return '<li class="bud'+(left<0?' over':pct>=85?' near':'')+'"><div class="bud-h"><b>'+esc(c)+'</b><span>'+(left<0?'超出 ':'剩余 ')+'<em>'+esc(moneyParts(Math.abs(left),c).num)+'</em></span></div><span class="bbar"><i style="width:'+pct.toFixed(1)+'%"></i></span><div class="bud-f"><span>本月 '+esc(moneyParts(used,c).num)+'</span><span>预算 '+esc(moneyParts(cap,c).num)+'</span></div></li>'}).join('');
  const budget='<section class="scard s-budget"><header class="scard-h"><div><h2>每月预算</h2><p>'+esc(ymLabel(start))+'</p></div>'+btn(db.budgets.length?'修改':'设置预算','budget-edit','','ghost sm')+'</header><ul class="buds">'+brows+'</ul></section>';
  statPick=statCurPick(codes,code,'币种');
  return '<div class="sgrid">'+forecast+comp+top+budget+'</div>';
}
function compact(v){if(v>=10000)return (v/10000).toFixed(v>=100000?0:1)+'万';if(v>=1000)return (v/1000).toFixed(1).replace(/\.0$/,'')+'k';return v>=100?Math.round(v)+'':v.toFixed(2).replace(/\.00$/,'')}
function budgetEditor(){
  const codes=[...new Set([...db.budgets.map(b=>b.currency),...statCurrencies()])].sort();
  const row=(c,v)=>'<div class="brow"><input name="bc" maxlength="3" aria-label="币种" value="'+esc(c)+'" placeholder="CNY"><input name="ba" inputmode="decimal" maxlength="40" aria-label="每月预算" value="'+esc(v)+'" placeholder="不设"></div>';
  const body='<form id="budgetForm" novalidate><div class="brows"><div class="brow brow-h"><span>币种</span><span>每月预算</span></div>'+
    codes.map(c=>row(c,db.budgets.find(b=>b.currency===c)?.amount||'')).join('')+row('','')+'</div><p class="err" id="budgetErr" role="alert" hidden></p></form>';
  modal('每月预算',body,'<span class="sp"></span>'+btn('取消','close')+'<button type="submit" form="budgetForm" class="btn pri sm">保存</button>');
}
function saveBudgets(){
  const f=$('#budgetForm'),cs=[...f.querySelectorAll('[name=bc]')],as=[...f.querySelectorAll('[name=ba]')],items=[],seen=new Set();
  const fail=t=>{const e=$('#budgetErr');e.textContent=t;e.hidden=false};
  for(let i=0;i<cs.length;i++){const c=cs[i].value.trim().toUpperCase(),a=as[i].value.trim().replace(/,/g,'');if(!c&&!a)continue;if(!a)continue;
    if(!/^[A-Z]{3}$/.test(c))return fail('币种需为 3 位字母代码。');if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(a))return fail('预算须是非负数。');
    if(seen.has(c))return fail(c+' 填了两次。');seen.add(c);items.push({currency:c,amount:a})}
  confirmDo('保存预算',items.length?'保存 '+items.map(x=>x.currency+' '+x.amount).join('、')+' 的每月预算？':'清除全部预算？',async()=>{
    const r=await api('budgets','PUT',{items});db.budgets=Array.isArray(r.items)?r.items:[];++readSeq;closeModal();render();toast('预算已保存');
  });
}
function statAction(a,id){
  if(a==='stat-mode'){statMode=id==='actual'?'actual':'forecast'}
  else if(a==='stat-actual-month')actualMonth=id;
  else if(a==='stat-cur'){statCur=id;statMonth=null;statMonthPicked=false;statAll=false}
  else if(a==='stat-month'){statMonth=id;statMonthPicked=true}
  else if(a==='stat-dim'){statDim=id;statAll=false}
  else if(a==='stat-all')statAll=!statAll;
  else if(a==='budget-edit')return budgetEditor();
  render();
  document.querySelector(`[data-act="${a}"][data-id="${id}"]`)?.focus({preventScroll:true});
}

/* ================= 数据：CSV 导入导出 · 日历 .ics · 完整备份与恢复 ================= */
function download(name,text,mime){
  const blob=new Blob([text],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.rel='noopener';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
const stamp=()=>today().replaceAll('-','');
const CSV_COLS=['名称','金额','币种','类型','周期','下次到期','续费方式','付款渠道','关联卡','分类','结束日期','状态','准备取消','最晚取消日','管理链接','备注'];
const KIND_TEXT={rec:'周期订阅',trial:'试用',once:'一次性',life:'永久/买断'};
function csvCell(v){let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;return /[",\n\r]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t}
function exportCSV(){
  const rows=db.subs.slice().sort((a,b)=>(a.due||'9999')<(b.due||'9999')?-1:1).map(s=>[s.name,s.amount,s.currency,KIND_TEXT[s.type],s.type==='rec'?cycLabel(s.cycle):'',s.due||'',s.type==='rec'?(s.mode==='auto'?'自动扣款':'手动续费'):'',chLabel(s),cardName(s.cardId),catOf(s),s.endDate||'',{active:'启用',paused:'已暂停',archived:'已归档'}[s.status],s.cancelPlanned?'是':'',s.cancelBy||'',s.manageUrl,s.note]);
  download('续簿订阅-'+stamp()+'.csv','\ufeff'+[CSV_COLS,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
  toast('已导出 '+rows.length+' 项订阅');
}
function csvTemplate(){
  const sample=[['Netflix','68','CNY','周期订阅','每月',addDays(today(),10),'自动扣款','银行卡','','影音','','','','','https://www.netflix.com/account',''],['域名 example.com','12.5','USD','周期订阅','每年',addDays(today(),90),'手动续费','PayPal','','云与服务器','','','','','',''],['某软件','299','CNY','永久/买断','','','','支付宝','','工具','','','','','','买断版']];
  download('续簿导入模板.csv','\ufeff'+[CSV_COLS,...sample].map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
function parseCSV(text){
  text=text.replace(/^\ufeff/,'');const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;else if(c===','){row.push(cell);cell=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}
    else cell+=c}
  if(cell!==''||row.length){row.push(cell);rows.push(row)}
  return rows.filter(r=>r.some(x=>x.trim()!==''));
}
const HEAD={name:['名称','name','服务','订阅','title'],amount:['金额','amount','price','价格','费用','cost'],currency:['币种','currency','货币'],kind:['类型','kind','type'],period:['周期','period','cycle','billing','frequency','计费周期'],
  due:['下次到期','到期','到期日','due','next','next payment','renewal','续费日','日期','date'],mode:['续费方式','mode','自动续费','autopay'],pay:['付款渠道','payment','payment method','payment_method','支付方式','渠道'],card:['关联卡','card','银行卡'],
  cat:['分类','category','类别','tag'],end:['结束日期','end','end_date','end date'],status:['状态','status'],cancel:['准备取消','to cancel','cancel'],cancelBy:['最晚取消日','cancel by','cancel_by'],url:['管理链接','url','manage_url','link','网址','官网'],note:['备注','note','notes','memo']};
function normDate(v){const m=String(v||'').trim().match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/);if(!m)return null;const d=F(+m[1],+m[2],+m[3]);return validDate(d)?d:null}
function parsePeriod(v){
  const t=String(v||'').trim().toLowerCase().replace(/\s+/g,'');if(!t)return{unit:'month',n:1};
  const fixed={'每日':['day',1],'每天':['day',1],'daily':['day',1],'day':['day',1],'每周':['week',1],'weekly':['week',1],'week':['week',1],'每月':['month',1],'月付':['month',1],'月':['month',1],'monthly':['month',1],'month':['month',1],
    '每季度':['month',3],'每季':['month',3],'季付':['month',3],'quarterly':['month',3],'每半年':['month',6],'半年':['month',6],'semiannual':['month',6],'每年':['year',1],'年付':['year',1],'年':['year',1],'yearly':['year',1],'annual':['year',1],'annually':['year',1],'year':['year',1]};
  if(fixed[t])return{unit:fixed[t][0],n:fixed[t][1]};
  let m=t.match(/^每?(\d{1,3})(天|日|周|个?月|年)$/);if(m)return{unit:{'天':'day','日':'day','周':'week','月':'month','个月':'month','年':'year'}[m[2]],n:+m[1]};
  m=t.match(/^(?:every)?(\d{1,3})(day|week|month|year)s?$/);if(m)return{unit:m[2],n:+m[1]};
  return null;
}
function rowToItem(rec,line){
  const err=[];const name=(rec.name||'').trim();if(!name)err.push('缺少名称');
  const rawAmt=(rec.amount||'').replace(/[,\s¥￥$€£]/g,'');const amount=rawAmt||'0';if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(amount))err.push('金额无效');
  const currency=((rec.currency||'').trim()||'CNY').toUpperCase();if(!/^[A-Z]{3}$/.test(currency))err.push('币种无效');
  const kt=(rec.kind||'').trim().toLowerCase();
  const kind=/试用|trial/.test(kt)?'trial':/一次|once|one-time/.test(kt)?'once':/永久|买断|lifetime/.test(kt)?'lifetime':'recurring';
  const item={name,amount,currency,kind,payment_method:(rec.pay||'').trim(),category:(rec.cat||'').trim().slice(0,24),note:(rec.note||'').trim().slice(0,300),reminders:kind==='lifetime'?[]:db.defaults.slice()};
  if(kind!=='lifetime'){const d=normDate(rec.due);if(!d)err.push('到期日无效（用 YYYY-MM-DD）');item.due=d}else item.due=null;
  if(kind==='recurring'){const p=parsePeriod(rec.period);if(!p)err.push('看不懂周期「'+rec.period+'」');else{item.period=p.unit;item.interval=p.n}
    item.mode=/自动|auto|yes|是|true/i.test(rec.mode||'')?'auto':'manual';
    const e=normDate(rec.end);if(rec.end&&rec.end.trim()&&!e)err.push('结束日期无效');if(e)item.end_date=e}
  const url=(rec.url||'').trim();if(url){if(/^https?:\/\/[^\s/@]+/i.test(url))item.manage_url=url;else err.push('管理链接无效')}
  if(/^(是|yes|true|1)$/i.test((rec.cancel||'').trim())&&kind!=='lifetime'){item.cancel_planned=true;const c=normDate(rec.cancelBy);if(c)item.cancel_by=c}
  const card=(rec.card||'').trim();if(card){const c=db.cards.find(x=>x.name===card);if(c)item.card_id=Number(c.id);else item.cardMiss=card}
  return{line,item,err,dup:db.subs.some(s=>s.name.trim().toLowerCase()===name.toLowerCase())};
}
let importRows=null;
function readCSVFile(file){
  if(file.size>2*1024*1024)return toast('CSV 文件不能超过 2MB');
  const r=new FileReader();
  r.onload=()=>{
    const rows=parseCSV(String(r.result));if(rows.length<2)return toast('CSV 里没有数据行');
    const head=rows[0].map(h=>h.trim().toLowerCase());
    const col=Object.fromEntries(Object.entries(HEAD).map(([k,alias])=>[k,head.findIndex(h=>alias.includes(h))]));
    if(col.name<0)return toast('找不到「名称」列。可以先下载模板对照。');
    if(rows.length>501)return toast('一次最多导入 500 行');
    importRows=rows.slice(1).map((r,i)=>{const rec=Object.fromEntries(Object.entries(col).map(([k,j])=>[k,j>=0?(r[j]??''):'']));const x=rowToItem(rec,i+2);x.on=!x.err.length&&!x.dup;return x});
    showImport();
  };
  r.onerror=()=>toast('无法读取文件');
  r.readAsText(file,'utf-8');
}
function showImport(){
  const ok=importRows.filter(x=>!x.err.length),n=importRows.filter(x=>x.on).length;
  const list=importRows.map((x,i)=>{const it=x.item;const meta=x.err.length?'<span class="err">第 '+x.line+' 行：'+esc(x.err.join('；'))+'</span>':
    esc([KIND_TEXT[{recurring:'rec',trial:'trial',once:'once',lifetime:'life'}[it.kind]],it.kind==='recurring'?cycLabel({unit:it.period,n:it.interval})+'·'+(it.mode==='auto'?'自动':'手动'):'',it.due?'到期 '+it.due:'',it.category].filter(Boolean).join(' · '))+(x.dup?' <span class="bd cancel">已有同名</span>':'')+(it.cardMiss?' <span class="bd off">卡「'+esc(it.cardMiss)+'」不存在，不关联</span>':'');
    return '<li class="imp'+(x.err.length?' is-bad':'')+'"><label><input type="checkbox" data-imp="'+i+'"'+(x.on?' checked':'')+(x.err.length?' disabled':'')+'><span class="imp-m"><b>'+esc(it.name||'（无名称）')+'</b><small>'+meta+'</small></span><span class="num">'+(x.err.length?'':esc(money(it.amount,it.currency)))+'</span></label></li>'}).join('');
  const body='<p class="hint">共 '+importRows.length+' 行，'+ok.length+' 行可导入。默认不勾选与现有订阅同名的行。点「导入所选」才会写入。</p><ul class="imps">'+list+'</ul>';
  modal('确认导入',body,btn('取消','close')+'<span class="sp"></span>'+btn('导入所选（'+n+'）','imp-go','','pri sm'));
  $('#mBox').querySelector('.imps').addEventListener('change',e=>{const i=e.target.dataset.imp;if(i==null)return;importRows[+i].on=e.target.checked;const c=importRows.filter(x=>x.on).length;const b=$('#mBox [data-act="imp-go"]');b.textContent='导入所选（'+c+'）';b.disabled=!c});
}
function runImport(){
  const picked=importRows?.filter(x=>x.on&&!x.err.length).map(x=>{const{cardMiss,...it}=x.item;return it})||[];
  if(!picked.length)return toast('没有勾选任何行');
  confirmDo('导入订阅','导入 '+picked.length+' 项订阅？全部校验通过才会写入；有一行不通过则全部不导入。',async()=>{
    const r=await api('subscriptions/import','POST',{items:picked});
    importRows=null;closeModal();await refreshData();toast('已导入 '+(r.items?.length||picked.length)+' 项');
  });
}
function icsText(v){return String(v).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')}
function exportICS(){
  const now=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z'),start=today().slice(0,7),ev=[],seen=new Set();
  const push=(uid,day,summary)=>{if(seen.has(uid))return;seen.add(uid);ev.push(['BEGIN:VEVENT','UID:'+uid+'@'+location.hostname,'DTSTAMP:'+now,'DTSTART;VALUE=DATE:'+day.replaceAll('-',''),'DTEND;VALUE=DATE:'+addDays(day,1).replaceAll('-',''),'SUMMARY:'+icsText(summary),'TRANSP:TRANSPARENT','END:VEVENT'].join('\r\n'))};
  for(let i=0;i<12;i++)for(const evs of eventsForMonth(ymAdd(start,i)).values())for(const e of evs){
    if(e.paid||!isActive(e.s)||e.day<today())continue;
    const s=e.s,label=s.type==='trial'?'试用结束':s.type==='once'?'到期':s.mode==='auto'?'自动扣款':'续费';
    push(s.id+'-'+e.day,e.day,label+' · '+s.name+(e.projected?'（预计）':''));
  }
  for(const s of db.subs){const c=isActive(s)&&cancelDeadline(s);if(c&&c>=today())push('cancel-'+s.id+'-'+c,c,'最晚取消 · '+s.name)}
  if(!ev.length)return toast('未来 12 个月没有可导出的日期');
  download('续簿续费日历-'+stamp()+'.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Xubu//续簿//ZH','CALSCALE:GREGORIAN','X-WR-CALNAME:续簿续费',...ev,'END:VCALENDAR'].join('\r\n')+'\r\n','text/calendar;charset=utf-8');
  toast('已导出 '+ev.length+' 个日期（不含金额）');
}
async function downloadBackup(silent){
  const data=await api('export');
  download('续簿备份-'+stamp()+'-'+bj().t.slice(11).replace(':','')+'.json',JSON.stringify(data,null,1),'application/json');
  if(!silent)toast('已下载备份：'+data.subscriptions.length+' 项订阅、'+data.cards.length+' 张卡片');
  return data;
}
function readBackupFile(file){
  if(file.size>40*1024*1024)return toast('备份文件过大');
  const r=new FileReader();
  r.onload=()=>{
    let data;try{data=JSON.parse(String(r.result))}catch{return toast('不是有效的 JSON 文件')}
    if(data?.format!=='renewal-desk-backup'||data.version!==1||!Array.isArray(data.subscriptions)||!Array.isArray(data.cards))return toast('这不是续簿导出的备份文件');
    confirmDo('从备份恢复',`备份时间 ${data.exported_at||'未知'}，含 ${data.subscriptions.length} 项订阅、${data.cards.length} 张卡片、${(data.budgets||[]).length} 个预算。\n恢复会替换当前全部订阅、卡片和预算（Telegram 设置不变）。开始前会先自动下载一份当前数据的备份。`,async()=>{
      await downloadBackup(true);
      const res=await api('restore','POST',{data});
      await refreshData();toast(`已恢复 ${res.subscriptions} 项订阅、${res.cards} 张卡片`);
    });
    $('#cOk').className='btn danger solid';$('#cOk').textContent='替换并恢复';
  };
  r.onerror=()=>toast('无法读取文件');
  r.readAsText(file,'utf-8');
}
function dataPanel(){
  const n=db.subs.length;
  const item=(t,d,b)=>'<div class="ditem"><div><b>'+t+'</b><p>'+d+'</p></div><div class="ditem-b">'+b+'</div></div>';
  return '<section class="panel dpanel"><div class="panel-h"><h2>数据</h2><span class="panel-meta">'+n+' 项订阅 · '+db.cards.length+' 张卡</span></div><div class="panel-b">'+
    item('导入 CSV','先预览再写入',btn('选择文件','data-csv-in','','ghost sm')+btn('模板','data-csv-tpl','','quiet sm'))+
    item('导出 CSV','Excel / Numbers',btn('导出','data-csv-out','','ghost sm'))+
    item('导出日历','未来 12 个月的 .ics 快照',btn('导出 .ics','data-ics','','ghost sm'))+
    item('完整备份','JSON，不含 TG 令牌',btn('下载','data-backup','','ghost sm'))+
    item('从备份恢复','替换全部数据',btn('选择备份','data-restore','','danger sm'))+
    '<input type="file" id="csvIn" accept=".csv,text/csv" hidden><input type="file" id="bakIn" accept=".json,application/json" hidden></div></section>';
}
document.addEventListener('change',e=>{
  if(e.target.id==='csvIn'||e.target.id==='bakIn'){const f=e.target.files?.[0];e.target.value='';if(!f||!authed)return;(e.target.id==='csvIn'?readCSVFile:readBackupFile)(f)}
});
function dataAction(a){
  if(a==='data-csv-in')return $('#csvIn')?.click();
  if(a==='data-csv-tpl')return csvTemplate();
  if(a==='data-csv-out')return exportCSV();
  if(a==='data-ics')return exportICS();
  if(a==='data-backup')return void writeJob(()=>downloadBackup(false));
  if(a==='data-restore')return $('#bakIn')?.click();
  if(a==='imp-go')return runImport();
}

/* ================= 银行卡包 ================= */
const IMG_OK=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const safeImg=v=>typeof v==='string'&&v.length<=1400000&&IMG_OK.test(v)?v:null;
const MIME={'image/png':1,'image/jpeg':1,'image/webp':1};
let cardCur=null,upSeq=0;
const linked=id=>db.subs.filter(s=>s.cardId===id);

function cardFace(c,lg=false,thumb=false){
  const img=safeImg(c.img)||sameImagePath(c.img,c.id,'cards','image');
  const key=Object.hasOwn(FACES,c.face)?c.face:'ink', d=FACES[key];
  const cls='ca'+(lg?' ca--large':'')+(thumb?' ca--thumb':'');
  if(!img&&d.bank){
    const title=esc(faceTitle(key));
    const art='<div class="'+cls+' bank-art"><img src="/assets/banks/'+key+'.webp'+(d.assetVersion?'?v='+encodeURIComponent(d.assetVersion):'')+'" decoding="async" '+(thumb?'loading="lazy" ':'')+'alt="'+title+'" title="'+title+'"></div>';
    return thumb?art:'<div class="bank-card">'+art+'<div class="ca__name bank-name">'+esc(c.name||'未命名卡片')+'</div></div>';
  }
  const picture=img?'<img class="ca__cover" src="'+esc(img)+'" alt="" decoding="async">':'';
  const logo=!img&&key.startsWith('net-')?'<div class="ca__mark"><img class="ca__logo" src="/assets/faces/'+d.slug+'.svg" alt="'+(thumb?'':esc(d.label))+'" decoding="async"></div>':'';
  return '<div class="'+cls+'" data-brand="'+(img?'photo':d.slug)+'" data-tex="'+(img?'photo':d.texture)+'" data-lay="'+(img?'a':d.layout)+'" data-plate="'+(img?'none':d.plate)+'"'+(thumb?' aria-hidden="true"':'')+'><div class="ca__face">'+
    picture+(thumb?'':'<div class="ca__name">'+esc(c.name||'未命名卡片')+'</div>')+logo+'</div></div>';
}

const CARD_EXPIRY_NOTICE_DAYS=90;
function cardExpiry(c,day=today()){
  if(!validCardExpiry(c.expiry))return null;
  const {y,m}=P(c.expiry), days=diff(day,F(y,m,dim(y,m)));
  return {days,label:days<0?'已到期':days<=CARD_EXPIRY_NOTICE_DAYS?'即将到期':''};
}
function cardShortMeta(c){
  return [c.last4?'尾号 '+c.last4:'',c.currency,c.expiry?'有效期 '+c.expiry:''].filter(Boolean).join(' · ');
}
function expiringCards(){
  const day=today(), due=db.cards.map(c=>({c,status:cardExpiry(c,day)})).filter(x=>x.status?.label).sort((a,b)=>a.status.days-b.status.days);
  if(!due.length)return '';
  const available=loaded.has('subscriptions');
  const rows=due.map(({c,status})=>{
    const subs=available?linked(c.id):[];
    const subsText=available?(subs.length?'<div class="card-expiry-links" aria-label="关联订阅">'+subs.map(s=>btn(s.name,'card-sub',s.id,'quiet sm')).join('')+'</div>':'<span class="hint">暂无关联订阅</span>'):'<span class="hint">关联订阅暂不可读</span>';
    return '<li><div class="card-expiry-head"><div><strong>'+esc(c.name)+'</strong><span class="card-expiry-flag" data-expired="'+(status.days<0)+'">'+status.label+'</span><p class="hint">'+esc(cardShortMeta(c))+'</p></div>'+btn('查看卡片','card-open',c.id,'ghost sm')+'</div>'+subsText+'</li>';
  }).join('');
  return '<section class="card-expiry" aria-labelledby="cardExpiryHeading"><h2 id="cardExpiryHeading">待换卡<span>90 天内到期</span></h2><ul>'+rows+'</ul></section>';
}
function cardsView(){
  const tiles=db.cards.map(c=>{
    const ls=linked(c.id), status=cardExpiry(c), meta=cardShortMeta(c);
    return '<div class="ctile"><div class="cface" data-act="card-open" data-id="'+esc(c.id)+'">'+cardFace(c)+'</div>'+
      '<div class="card-tile-meta"><span>'+esc(meta)+'</span>'+(status?.label?'<span class="card-expiry-flag" data-expired="'+(status.days<0)+'">'+status.label+'</span>':'')+'</div>'+
      '<div class="cfoot"><span class="meta">'+(!loaded.has('subscriptions')?'—':ls.length?'<b>'+ls.length+'</b> 项订阅'+(()=>{const t=Object.create(null);for(const s of ls){const v=perMonth(s);if(v)t[s.currency]=(t[s.currency]||0)+v}const r=convertedTotals(t),k=Object.keys(r.totals).sort();return k.length?' · '+k.map(c=>esc(money(r.totals[c],c))).join(' + ')+'/月':''})():'未关联订阅')+'</span>'+
      '<div class="ops">'+btn('编辑','card-edit',c.id,'quiet sm')+btn('删除','card-del',c.id,'quiet sm danger')+'</div></div></div>';
  }).join('');
  const add='<button type="button" class="addcard" data-act="card-new"><b aria-hidden="true">＋</b><span>添加卡片</span></button>';
  return expiringCards()+'<div class="cards">'+tiles+(db.cards.length?'':add)+'</div>';
}

/* ---------- 编辑器：卡组织、经典、自定义共用一套卡面选择器 ---------- */
const faceQuery=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]+/gu,'');
const FACE_SEARCH=Object.fromEntries(Object.entries(FACES).map(([key,d])=>[key,faceQuery([key,d.bank||'',d.label,...(d.aliases||[])].join(' '))]));
const COVER_GROUPS=[['bank','银行'],['network','卡组织'],['classic','经典'],['custom','自定义']];
const faceTitle=key=>key==='photo'?'当前自定义卡面':[FACES[key].bank,FACES[key].label].filter(Boolean).join(' · ');
const CARD_PREF_KEY='renewal-desk.card-face-picks.v1';
function readCardPicks(){
  try{
    const stored=JSON.parse(localStorage.getItem(CARD_PREF_KEY));
    const clean=list=>Array.isArray(list)?[...new Set(list.filter(k=>typeof k==='string'&&Object.hasOwn(FACES,k)))]:[];
    return {favorites:clean(stored?.favorites),recent:clean(stored?.recent).slice(0,6)};
  }catch{return {favorites:[],recent:[]}}
}
let cardPicks=readCardPicks();
function rememberCardPicks(){try{localStorage.setItem(CARD_PREF_KEY,JSON.stringify(cardPicks))}catch{}}
function cardQuickPicks(){
  const active=cardDraft.img?'photo':cardDraft.face, quick=$('#cardQuickPicks');
  const rows=[['收藏',cardPicks.favorites],['最近保存',cardPicks.recent]].map(([label,keys])=>
    keys.length?'<div class="cp-quick-row"><h3>'+label+'</h3><div>'+keys.map(k=>'<button type="button" class="btn ghost sm" data-act="card-face" data-id="'+k+'" aria-pressed="'+(k===active)+'" title="'+esc(faceTitle(k))+'">'+esc(faceTitle(k))+'</button>').join('')+'</div></div>':'').join('');
  quick.innerHTML=rows;
  quick.hidden=!rows||!!cardDraft.query?.trim();
  const fav=$('#cardFavorite'), marked=cardPicks.favorites.includes(active);
  fav.hidden=active==='photo';
  fav.setAttribute('aria-pressed',String(marked));
  fav.textContent=marked?'★ 已收藏':'☆ 收藏';
}
function cardFaceOption(key,c,selected){
  const label=key==='photo'?'当前自定义卡面':FACES[key].label;
  const title=esc(faceTitle(key));
  return '<button type="button" class="cp-opt" role="radio" aria-checked="'+selected+'" aria-label="'+title+'" tabindex="-1" data-act="card-face" data-id="'+key+'" title="'+title+'">'+
    cardFace(c,false,true)+'<span class="cp-lbl">'+esc(label)+'</span></button>';
}
const CARD_EXTRA_FIELDS=['last4','currency','expiry','note'];
const CARD_EXTRA_IDS={last4:'cardLast4',currency:'cardCurrency',expiry:'cardExpiry',note:'cardNote'};
function cardExtraValue(d,key){
  const value=d[key].trim();return key==='currency'?value.toUpperCase():value;
}
function sensitiveCardText(text){
  const value=text.normalize('NFKC');
  return /\p{Nd}(?:[\s.\-–—·‐‑\u200b]*\p{Nd}){11}/u.test(value)||/(?:\b(?:cvv2?|cvc2?|cid|cav2|security\s+code)\b|安全码|验证码|校验码)\s*[:：=\-]?\s*\p{Nd}/iu.test(value);
}
function cardExtraEditor(d){
  return '<details class="cp-extra"'+(d.extrasOpen?' open':'')+'><summary>卡片资料（可选）</summary><div class="cp-extra-fields">'+
    '<label class="f">卡号尾号 <input id="cardLast4" inputmode="numeric" autocomplete="off" placeholder="4 位数字" value="'+esc(d.last4)+'"></label>'+
    '<label class="f">币种 <input id="cardCurrency" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="如 CNY" value="'+esc(d.currency)+'"></label>'+
    '<label class="f">有效期至 <input id="cardExpiry" maxlength="7" autocomplete="off" placeholder="YYYY-MM" value="'+esc(d.expiry)+'"></label>'+
    '<label class="f cp-note">备注 <textarea id="cardNote" rows="2" maxlength="240" placeholder="如：用于工作订阅">'+esc(d.note)+'</textarea></label>'+
    '<p class="hint">请勿填写完整卡号或安全码，也不要上传含有这些信息的实卡照片。</p></div></details>';
}
function cardEditor(){
  const d=cardDraft, selected=d.img?'photo':d.face;
  d.pickerImg=undefined;
  const groups=COVER_GROUPS.map(([key,label])=>{
    const faces=Object.keys(FACES).filter(k=>key===(FACES[k].bank?'bank':k.startsWith('net-')?'network':'classic'));
    const bankGroups=key==='bank'?[...new Set(faces.map(k=>FACES[k].bank))].map(bank=>'<div class="issuer-block"><h4>'+esc(bank)+'</h4><div class="cp-grid">'+faces.filter(k=>FACES[k].bank===bank).map(k=>cardFaceOption(k,{face:k},k===selected)).join('')+'</div></div>').join(''):'';
    return '<section class="cp-group" id="cardGroup-'+key+'" aria-labelledby="cardGroupLabel-'+key+'"><h3 class="cp-gh" id="cardGroupLabel-'+key+'">'+label+' <span data-cp-count></span></h3><div class="cp-grid">'+
      (key==='custom'?'<button type="button" class="cp-opt cp-opt--upload" data-act="card-upload"><span class="ca ca--thumb ca--add" aria-hidden="true">＋</span><span class="cp-lbl">上传封面</span></button><div id="cardPhotoChoice" class="cp-photo-choice"></div>':
        bankGroups||faces.map(k=>cardFaceOption(k,{face:k},k===selected)).join(''))+'</div></section>';
  }).join('');
  const body='<form id="cardForm" novalidate><div class="cp-top"><div id="cardPrev" class="cp-preview">'+cardFace(d)+'</div>'+
    '<div class="cp-fields"><label class="f">卡片名称<input id="cardName" maxlength="40" autocomplete="off" value="'+esc(d.name)+'" placeholder="如：日常信用卡"></label>'+
    '<div class="cp-selection"><p id="cardFaceStatus" class="hint" role="status"></p><button type="button" class="btn ghost sm" id="cardFavorite" data-act="card-favorite" aria-label="收藏当前卡面" aria-pressed="false">☆ 收藏</button><button type="button" class="btn ghost sm" data-act="card-clearimg"'+(d.img?'':' hidden')+'>改回预设</button></div></div></div>'+
    '<div class="cp-tools"><input id="cardFaceSearch" type="search" class="cp-search" aria-label="搜索卡面" placeholder="搜银行或卡名，如中信、Sapphire" value="'+esc(d.query||'')+'">'+
    '<button type="button" class="btn ghost cp-upload" aria-label="上传封面" data-act="card-upload"><span aria-hidden="true">＋</span><span class="cp-upload-text">上传封面</span></button>'+
    '<input hidden id="cardCoverFile" type="file" accept="image/png,image/jpeg,image/webp" aria-label="上传 PNG、JPEG 或 WebP 卡面"></div>'+
    '<nav class="cp-tabs" aria-label="卡面分组">'+COVER_GROUPS.map(([key,label])=>'<button type="button" data-act="card-group" data-id="'+key+'" aria-controls="cardGroup-'+key+'">'+label+'</button>').join('')+'</nav>'+
    '<p class="hint cp-message" id="cardUpMsg" role="status"></p><p class="err cp-message" id="cardErr" role="alert" hidden></p>'+
    '<div class="cp-body" id="cardFaceScroll">'+cardExtraEditor(d)+'<div id="cardQuickPicks" class="cp-quick" aria-label="快捷卡面"></div>'+
    '<div id="cardFacePicker" role="radiogroup" aria-label="选择卡面">'+groups+'</div><p id="cardFaceEmpty" class="cp-empty" role="status" hidden>没有找到匹配的卡面</p></div></form>';
  modal(d.id?'编辑卡片':'添加卡片',body,btn('取消','card-cancel')+'<button type="submit" form="cardForm" class="btn pri"'+(d.uncertain||d.processing?' disabled':'')+'>保存</button>');
  const n=$('#cardName');n.addEventListener('input',()=>{
    if(cardDraft!==d)return;
    d.name=n.value;
    const label=$('#cardPrev .ca__name');if(label)label.textContent=d.name||'未命名卡片';
    if(n.hasAttribute('aria-invalid')){n.removeAttribute('aria-invalid');const err=$('#cardErr');err.textContent='';err.hidden=true}
  });
  const extras=$('.cp-extra');extras.addEventListener('toggle',()=>{d.extrasOpen=extras.open});
  for(const key of CARD_EXTRA_FIELDS){
    const input=$('#'+CARD_EXTRA_IDS[key]);
    input.addEventListener('input',()=>{
      d[key]=input.value;
      if(input.hasAttribute('aria-invalid')){input.removeAttribute('aria-invalid');upMsg('')}
    });
  }
  const f=$('#cardCoverFile');f.addEventListener('change',()=>{const file=f.files?.[0];f.value='';if(file)void upload(file)});
  const search=$('#cardFaceSearch');search.addEventListener('input',()=>{
    d.query=search.value;filterCardFaces();$('#cardFaceScroll').scrollTop=0;
  });
  search.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing)e.preventDefault()});
  const picker=$('#cardFacePicker');picker.addEventListener('keydown',e=>{
    const opt=e.target.closest('[role="radio"]');
    if(!opt||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    const options=visibleFaceOptions(), index=options.indexOf(opt);
    if(index<0)return;
    e.preventDefault();
    const step=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1;
    const target=options[e.key==='Home'?0:e.key==='End'?options.length-1:(index+step+options.length)%options.length];
    target.focus();target.click();
  });
  refreshCardPicker();
}
function visibleFaceOptions(){return [...$('#cardFacePicker').querySelectorAll('[role="radio"]')].filter(el=>!el.hidden&&!el.closest('.cp-group').hidden)}
function markCardGroup(key){
  $('#cardForm').querySelectorAll('.cp-tabs button').forEach(b=>{
    if(b.dataset.id===key)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
  });
}
function filterCardFaces(){
  const words=(cardDraft.query||'').split(/\s+/).map(faceQuery).filter(Boolean);
  const quick=$('#cardQuickPicks');quick.hidden=!!words.length||!quick.childElementCount;
  const matches=text=>words.every(w=>text.includes(w));
  const shown=[];
  for(const [key] of COVER_GROUPS){
    const group=$('#cardGroup-'+key), opts=[...group.querySelectorAll('.cp-opt')];
    opts.forEach(el=>{el.hidden=!matches(FACE_SEARCH[el.dataset.id]||'自定义上传封面卡面图片photoimageuploadcustompngjpegwebp')});
    group.querySelectorAll('.issuer-block').forEach(box=>box.hidden=!box.querySelector('.cp-opt:not([hidden])'));
    const count=opts.filter(el=>!el.hidden).length;
    group.hidden=!count;
    group.querySelector('[data-cp-count]').textContent=key==='custom'?'':count;
    $('#cardForm .cp-tabs [data-id="'+key+'"]').hidden=!count;
    if(count)shown.push(key);
  }
  const options=visibleFaceOptions();
  const focusable=options.find(el=>el.getAttribute('aria-checked')==='true')||options[0];
  $('#cardFacePicker').querySelectorAll('[role="radio"]').forEach(el=>{el.tabIndex=el===focusable?0:-1});
  $('#cardFaceEmpty').hidden=!!shown.length;
  const current=$('#cardForm .cp-tabs [aria-current]')?.dataset.id;
  markCardGroup(shown.includes(current)?current:shown[0]);
}
function refreshCardPicker(){
  const d=cardDraft, photo=$('#cardPhotoChoice'), selected=d.img?'photo':d.face;
  $('#cardPrev').innerHTML=cardFace(d);
  const nextLabel='已选 · '+faceTitle(selected);
  if($('#cardFaceStatus').textContent!==nextLabel)$('#cardFaceStatus').textContent=nextLabel;
  $('#cardForm [data-act="card-clearimg"]').hidden=!d.img;
  if(d.img!==d.pickerImg){photo.innerHTML=d.img?cardFaceOption('photo',d,true):'';d.pickerImg=d.img}
  $('#cardFacePicker').querySelectorAll('[role="radio"]').forEach(el=>el.setAttribute('aria-checked',String(el.dataset.id===selected)));
  $('button[form=cardForm]').disabled=!!(d.processing||d.uncertain);
  cardQuickPicks();filterCardFaces();
}
function selectCardFace(id){
  if(!cardDraft||!Object.hasOwn(FACES,id))return;
  const quickFocus=document.activeElement?.closest('#cardQuickPicks .cp-quick-row');
  const row=quickFocus?[...quickFocus.parentNode.children].indexOf(quickFocus):-1;
  ++upSeq;Object.assign(cardDraft,{face:id,img:null,processing:false});
  refreshCardPicker();upMsg('');
  if(row>=0)$('#cardQuickPicks').children[row]?.querySelector('[data-id="'+id+'"]')?.focus({preventScroll:true});
}
function upMsg(t,bad){
  const m=$(bad?'#cardErr':'#cardUpMsg'), o=$(bad?'#cardUpMsg':'#cardErr');
  if(m){m.textContent=t;m.hidden=!t}
  if(o){o.textContent='';o.hidden=true}
  $('#cardName')?.removeAttribute('aria-invalid');
}

async function sniff(file){
  const bytes=new Uint8Array(await file.arrayBuffer()), header=xbIconPicker.rasterHeader(bytes,true);
  return header&&'image/'+header[0]===file.type&&header[1]>0&&header[2]>0&&header[1]<=8192&&header[2]<=8192&&header[1]*header[2]<=24*1024*1024;
}
function decode(file){
  return new Promise((ok,no)=>{
    const u=URL.createObjectURL(file),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(u);im.naturalWidth&&im.naturalHeight?ok(im):no()};
    im.onerror=()=>{URL.revokeObjectURL(u);no()};
    im.src=u;
  });
}
function encode(im){
  let w=im.naturalWidth,h=im.naturalHeight,k=Math.min(1,1200/w,760/h);
  for(let round=0;round<6;round++){
    const cv=document.createElement('canvas');
    cv.width=Math.max(1,Math.round(w*k));cv.height=Math.max(1,Math.round(h*k));
    const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);
    for(const q of [0.88,0.78,0.66,0.52]){
      let u=cv.toDataURL('image/webp',q);
      if(!u.startsWith('data:image/webp'))u=cv.toDataURL('image/jpeg',q);
      if(u.length*0.75<1e6&&safeImg(u))return u;
    }
    k*=0.7;
  }
  return null;
}
async function upload(file){
  const d=cardDraft;if(!d)return;
  if(!MIME[file.type])return upMsg('仅支持 PNG、JPEG、WebP 图片',true);
  if(file.size>20*1024*1024)return upMsg('原图超过 20MB，请换一张',true);
  const seq=++upSeq;
  d.processing=true;const submit=$('button[form=cardForm]');submit.disabled=true;upMsg('正在校验与压缩…');
  try{
    if(!await sniff(file))throw new Error('文件格式不符或像素过大，请换一张图片');
    if(seq!==upSeq||cardDraft!==d)return;
    const im=await decode(file).catch(()=>{throw new Error('图片无法解码')});
    if(im.naturalWidth>16000||im.naturalHeight>16000)throw new Error('图片尺寸过大');
    const u=encode(im);
    if(!u)throw new Error('无法压缩到 1MB 以内');
    if(seq!==upSeq||cardDraft!==d)return;
    d.processing=false;d.img=u;refreshCardPicker();upMsg('已使用自定义卡面（约 '+Math.round(u.length*0.75/1024)+'KB），保存后生效');
  }catch(e){if(seq===upSeq&&cardDraft===d)upMsg((e&&e.message)||'上传失败，未作修改',true)}
  finally{if(seq===upSeq&&cardDraft===d){d.processing=false;const save=$('button[form=cardForm]');if(save)save.disabled=!!d.uncertain}}
}

/* ---------- 详情 ---------- */
function cardDetail(id){
  const c=cardById(id);if(!c){closeModal();render();return toast('卡片不存在')}
  cardCur=id;ctx=null;
  const available=loaded.has('subscriptions'), ls=available?linked(id):[], status=cardExpiry(c);
  const rows=ls.map(s=>{const b=dueBits(s);return '<li><button type="button" class="cl-main" data-act="card-sub" data-id="'+esc(s.id)+'" aria-label="查看 '+esc(s.name)+'"><span class="av svc-av">'+svcIcon(chosenIcon(s))+'</span>'+
    '<span class="cl-txt"><b>'+esc(s.name)+'</b><small>'+esc(s.type==='rec'?cycLabel(s.cycle):TYPES[s.type]||'')+' · '+esc(s.due&&s.type!=='life'?dlabel(s.due):'无到期日')+'</small></span>'+
    '<span class="cl-amt"><span>'+moneyHTML(s.amount,s.currency)+'</span><em class="dd'+(b.tone?' '+b.tone:'')+'">'+esc(b.rel)+'</em></span></button>'+btn('解绑','card-unlink',s.id,'quiet danger sm')+'</li>'}).join('');
  const others=available?db.subs.filter(s=>s.cardId!==id):[];
  const opts=others.map(s=>{const o=cardName(s.cardId);return '<option value="'+esc(s.id)+'">'+esc(s.name)+(o?'（当前：'+esc(o)+'）':'')+'</option>'}).join('');
  const per=Object.create(null);for(const s of ls){const m=perMonth(s);if(m)per[s.currency]=(per[s.currency]||0)+m}
  const perText=Object.keys(per).sort().map(k=>money(per[k],k)).join(' + ');
  const fact=(k,v)=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>';
  const fields=[['尾号',c.last4],['币种',c.currency],['有效期至',c.expiry]];
  const meta=fact('关联订阅',available?'<b>'+ls.length+'</b> 项':'暂不可读')+(perText?fact('每月约',esc(perText)):'')+
    fields.filter(([,value])=>value).map(([label,value])=>fact(label,esc(value)+(label==='有效期至'&&status?.label?' <span class="bd cancel">'+status.label+'</span>':''))).join('');
  const body='<div class="cd"><div class="cd-top"><div class="cd-face">'+cardFace(c,true)+'</div><dl class="cd-meta">'+meta+'</dl></div>'+
    (c.note?'<p class="dnote">'+esc(c.note)+'</p>':'')+
    (status?.label?'<p class="note warn card-replace-note">卡片'+status.label+'。更换扣款卡时，请检查下方所有关联订阅。</p>':'')+
    '<section class="cd-subs"><h3>用这张卡付款的订阅</h3>'+
    (available?(rows?'<ul class="cl">'+rows+'</ul>':'<p class="cd-empty">还没有订阅关联到这张卡。</p>'):'<p class="hint">请重新读取订阅后再核对关联。</p>')+
    (others.length?'<div class="cd-link"><select id="cardLinkSel" aria-label="选择要关联的订阅">'+opts+'</select>'+btn('关联到此卡','card-link',id,'ghost sm')+'</div>':'')+'</section></div>';
  modal(c.name||'未命名卡片',body,btn('删除卡片','card-del',id,'quiet danger sm')+'<span class="sp"></span>'+btn('编辑卡片','card-edit',id,'ghost'),{kind:'card'});
}
async function bind(sid,cid,finish){
  updatedSub(await api(`subscriptions/${sid}`,'PUT',{card_id:cid?Number(cid):null}));
  render();finish?.();toast(cid?'已关联':'已解绑');
}
function startCard(c){
  const name=c?.name||'',face=c?.face||'ink',img=c?.img||null;
  const extras=Object.fromEntries(CARD_EXTRA_FIELDS.map(k=>[k,c?.[k]||'']));
  cardDraft={id:c?.id||null,name,face,img,...extras,baseline:{name:name.trim(),face,img,...extras}};
  cardEditor();
}
function saveCard(){
  const d=cardDraft;if(!d||d.processing||d.uncertain||pending)return;
  const n=$('#cardName'),name=n.value.trim();
  const invalid=(text,input=n)=>{
    upMsg(text,true);
    const section=input.closest('.cp-extra');if(section)section.open=true;
    input.setAttribute('aria-invalid','true');input.focus();
  };
  if(!name||(!d.id&&name.length>40)||(name!==d.baseline.name&&name.length>40))return invalid('请输入 1–40 字的卡片名称');
  if(name!==d.baseline.name&&sensitiveCardText(name))return invalid('名称中请勿填写完整卡号或安全码');
  const update={};
  if(!d.id||name!==d.baseline.name)update.name=name;
  for(const key of CARD_EXTRA_FIELDS){
    const input=$('#'+CARD_EXTRA_IDS[key]);d[key]=input.value;
    const value=cardExtraValue(d,key);
    if(value===d.baseline[key])continue;
    if(value&&!(key==='last4'?validCardLast4(value):key==='currency'?validCardCurrency(d[key].trim()):key==='expiry'?validCardExpiry(value):value.length<=240))
      return invalid({last4:'卡片尾号必须是 4 位数字',currency:'卡片币种必须是三位字母代码',expiry:'请输入有效的到期月份 YYYY-MM',note:'卡片备注限 240 字'}[key],input);
    if(key==='note'&&(sensitiveCardText(value)||/^\p{Nd}{3,4}$/u.test(value.normalize('NFKC'))))return invalid('备注中请勿填写完整卡号或安全码；尾号请填入尾号栏',input);
    update[key]=value||null;
  }
  if(!d.id||d.img!==d.baseline.img||d.face!==d.baseline.face){
    const image=safeImg(d.img);
    if(image)update.image=image;
    else if(!d.img)update.preset=apiFaces[d.face]||'ink';
  }
  if(!Object.keys(update).length){cardDraft=cardCur=null;return closeModal()}
  confirmDo(d.id?'确认修改卡片':'确认添加卡片',`保存「${name}」？`,async()=>{
    const item=updatedCard(await api(d.id?`cards/${d.id}`:'cards',d.id?'PUT':'POST',update));
    if(update.preset&&!item.img){cardPicks.recent=[item.face,...cardPicks.recent.filter(k=>k!==item.face)].slice(0,6);rememberCardPicks()}
    cardDraft=cardCur=null;closeModal();render();toast('卡片已保存');
  },false,error=>{
    if(!d.id&&uncertain(error)){
      d.uncertain=true;cardEditor();editorError('cardErr',error.message+' 请先关闭编辑并重新读取卡包，核对是否已添加。');void refreshData();return true;
    }
    return false;
  });
}

/* ---------- 路由 ---------- */
function cardAction(a,id,el){
  switch(a){
    case'card-new':return startCard(null);
    case'card-edit':{const c=cardById(id);return c?startCard(c):toast('卡片不存在')}
    case'card-face':return selectCardFace(id);
    case'card-favorite':{
      if(!cardDraft||cardDraft.img)return;
      const face=cardDraft.face, favorites=cardPicks.favorites;
      cardPicks.favorites=favorites.includes(face)?favorites.filter(k=>k!==face):[face,...favorites];
      rememberCardPicks();cardQuickPicks();return;
    }
    case'card-upload':return $('#cardCoverFile')?.click();
    case'card-clearimg':if(cardDraft){selectCardFace(cardDraft.face);$('#cardName')?.focus()}return;
    case'card-group':{
      const group=$('#cardGroup-'+id), picker=$('#cardFaceScroll');
      if(group&&!group.hidden&&picker){markCardGroup(id);picker.scrollTop+=group.getBoundingClientRect().top-picker.getBoundingClientRect().top-4}return;
    }
    case'card-cancel':return requestClose();
    case'card-open':return cardDetail(id);
    case'card-close':cardCur=null;return closeModal();
    case'card-sub':if(typeof openSub==='function')return openSub(id);return;
    case'card-unlink':{const s=byId(id),cid=cardCur;if(!s)return;
      return confirmDo('解除关联','确定让「'+s.name+'」不再关联此卡？订阅本身不会删除。',()=>bind(id,null,()=>cardDetail(cid)),true)}
    case'card-link':{
      const sel=$('#cardLinkSel'),sid=sel&&sel.value,s=sid&&byId(sid);
      if(!s||!cardById(id))return toast('请选择订阅');
      const old=cardName(s.cardId);
      return confirmDo(old?'改绑卡片':'关联卡片',old?'「'+s.name+'」当前关联「'+old+'」，确定改绑到此卡？':'将「'+s.name+'」关联到此卡？',()=>bind(sid,id,()=>cardDetail(id)),true);
    }
    case'card-del':{const c=cardById(id);if(!c)return;if(!loaded.has('subscriptions'))return toast('请重新读取订阅，再核对是否有相关绑定。');const k=linked(id).length;
      return confirmDo('删除卡片','确定删除「'+c.name+'」？'+(k?k+' 项订阅将解除关联，订阅不会被删除。':''),async()=>{
        await api(`cards/${id}`,'DELETE');++readSeq;
        db.subs.forEach(s=>{if(s.cardId===id)s.cardId=null});
        db.cards=db.cards.filter(x=>x.id!==id);
        if(cardDraft&&cardDraft.id===id)cardDraft=null;
        cardCur=null;closeModal();render();toast('卡片已删除，关联订阅已解绑');
      },true)}
  }
}

/* ================= 提醒设置与本地消息样式 ================= */
function tgSnapshot(){
  const t=today(),items=[];
  for(const s of db.subs){
    if(s.type==='life'||!usableDate(s.due)||!isActive(s))continue;
    const d=diff(t,s.due), manual=s.type==='rec'&&s.mode==='manual';
    if((d>=0&&d<=7)||(d<0&&manual))items.push({id:s.id,name:s.name,due:s.due,d,amount:s.amount,currency:s.currency,renewable:manual&&!!s.cycle,auto:s.type==='rec'&&s.mode==='auto',done:false});
  }
  items.sort((a,b)=>a.due.localeCompare(b.due));
  return{cmd:'/upcoming',at:bj().t,items};
}
function tgChat(){
  if(!tgMsg)return'<div class="msg bot">点下方命令预览消息样式（不会发送）。</div>';
  if(tgMsg.cmd==='/start')return'<div class="msg me">/start</div><div class="msg bot">你好，这里是续簿提醒机器人。<br>发送 /upcoming 查看近 7 天到期项和逾期的手动项目。</div>';
  const list=tgMsg.items.map(it=>{
    const when=it.d<0?'<b class="err">已逾期 '+(-it.d)+' 天</b>':it.d===0?'今天到期':it.d+' 天后';
    let op='';
    if(it.done)op='<span class="faint">✓ 已登记续费</span>';
    else if(it.renewable)op='<button type="button" class="tg-btn" data-act="tg-renew" data-id="'+esc(it.id+'|'+it.due)+'">登记实际续费 ›</button>';
    else if(it.auto)op='<span class="faint">自动扣款</span>';
    return'<div class="tg-item"><div><b>'+esc(it.name)+'</b> · '+esc(money(it.amount,it.currency))+'</div><div class="faint">'+esc(dlabel(it.due))+' · '+when+'</div>'+op+'</div>';
  }).join('');
  return'<div class="msg me">/upcoming</div><div class="msg bot">截至 '+esc(tgMsg.at)+'（北京时间）：'+(tgMsg.items.length?'':'<br>近 7 天没有到期项目，也没有逾期的手动项目。')+'</div>'+list;
}
function tgView(){
  const head='';
  if(!tg)return head;
  const st=tg.on?'<span class="pill on">已启用</span>':tg.configured?'<span class="pill pause">未启用</span>':'<span class="pill">未配置</span>';
  return head
  +'<div class="rgrid"><section class="panel"><div class="panel-h"><h2>Telegram 机器人</h2>'+st+'</div><div class="panel-b stack">'
  +'<form class="grid" id="tgForm" novalidate autocomplete="off">'
  +'<label class="f"><span>机主数字 ID</span><input id="tgUid" inputmode="numeric" value="'+esc(tgOwnerDraft??tg.uid)+'" autocomplete="off"></label>'
  +'<label class="f"><span>Bot Token'+(tg.hasToken?' · 已保存':'')+'</span><input id="tgTok" type="password" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="'+(tg.hasToken?'留空不改':'机器人令牌')+'"></label>'
  +'</form><p id="tgErr" class="err" role="alert"'+(tgErr?'':' hidden')+'>'+esc(tgErr)+'</p>'
  +'<p class="hint">先私聊机器人发送 <code>/start</code> · 每天北京时间 09:00 检查</p>'
  +'<div class="btnrow"><button type="submit" form="tgForm" class="btn ghost sm">保存</button>'
  +(tg.on?btn('暂停提醒','tg-pause'):btn('启用提醒','tg-enable','','pri sm'))
  +((tg.hasToken||tg.uid)?btn('清除配置','tg-clear','','danger sm'):'')+'</div>'
  +'</div></section>'
  +'<section class="panel tg"><div class="tg-h"><b>续簿 Bot</b><span class="faint">预览</span></div><div class="tg-b sim" id="tgChat">'+tgChat()+'</div>'
  +'<div class="btnrow">'+btn('/start','tg-cmd','start')+(loaded.has('subscriptions')?btn('/upcoming','tg-cmd','upcoming'):'')+'</div></section></div>';
}
function tgError(text){tgErr=text;const el=$('#tgErr');if(el){el.textContent=text;el.hidden=!text}}
function saveTelegram(action){
  if(!tg||pending)return;
  const pause=action==='tg-pause', enable=action==='tg-enable';
  const owner_id=(pause?tg.uid:$('#tgUid').value).trim();
  const enabled=pause?false:enable?true:tg.on;
  const token=pause?'':$('#tgTok').value.trim();
  if(owner_id&&(!/^\d{1,19}$/.test(owner_id)||BigInt(owner_id)<=0n||BigInt(owner_id)>=2n**63n))return tgError('请输入有效的正整数机主 ID。');
  if(enabled&&(!owner_id||(!tg.hasToken&&!token)))return tgError('启用提醒前请填写机主 ID 和机器人令牌。');
  const update={enabled,owner_id,...(token?{token}:{})};
  tgError('');
  confirmDo(pause?'确认暂停提醒':enable?'确认启用提醒':'确认保存提醒设置',pause?'暂停发送提醒，保留已保存的令牌和机主 ID。':'保存后使用此提醒配置。',async()=>{
    try{
      const answer=await api('telegram','PUT',update);++readSeq;tg=publicTG(answer);
      if(!pause)tgOwnerDraft=null;
      render({dropToken:!pause});toast(pause?'提醒已暂停':enable?'提醒已启用':'已保存提醒设置');
    } finally {
      if(token&&$('#tgTok'))$('#tgTok').value='';
      delete update.token;
    }
  },false,error=>{
    if(token){tgError(error.message+' 如需更换令牌，请重新输入。');if(uncertain(error))void refreshData();return true}
    return false;
  });
}
function tgAction(a,id){
  if(a==='tg-enable'||a==='tg-pause')return saveTelegram(a);
  if(a==='tg-clear'&&tg){
    return confirmDo('清除提醒配置','将清除已保存的机主 ID 和令牌，并停用提醒。确定吗？',async()=>{
      const answer=await api('telegram','DELETE');++readSeq;tg=publicTG(answer);tgOwnerDraft=null;tgMsg=null;tgErr='';render({dropToken:true});toast('已清除配置');
    },true);
  }
  if(a==='tg-cmd'){
    tgMsg=id==='start'?{cmd:'/start'}:tgSnapshot();$('#tgChat').innerHTML=tgChat();return;
  }
  if(a==='tg-renew'){
    const it=tgMsg?.items?.find(line=>line.id+'|'+line.due===id);
    if(it?.renewable&&!it.done)renewSub(it.id,it.due);
  }
}

const names={subs:'订阅管理',stats:'支出统计',cards:'银行卡包',remind:'提醒与数据'};let confirmation=null,timer,opener=null;
function btn(label,a,id='',cls='ghost sm'){return `<button type="button" class="btn ${esc(cls)}" data-act="${esc(a)}" data-id="${esc(id)}">${esc(label)}</button>`}
function toast(text){const e=$('#toast');e.textContent=text;e.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>e.classList.remove('show'),2300)}
const CLOSE_X='<button type="button" class="btn quiet mx" data-act="close" data-id="" aria-label="关闭" title="关闭"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>';
/* opt.kind：弹层种类（sub / sub-edit / card / card-edit / budget …）；opt.head：自定义页头，须含 h2#modalTitle */
function modal(title,body,foot,opt={}){
  const box=$('#mBox');
  box.dataset.surface=(body.includes('id="subForm"')||body.includes('id="cardForm"'))?'editor':'detail';
  box.dataset.kind=opt.kind||'';
  if(!$('#mLayer').classList.contains('show'))opener=document.activeElement;
  box.innerHTML=`<header class="mh${opt.head?' mh-hero':''}">${opt.head||'<h2 id="modalTitle"></h2>'}${CLOSE_X}</header><div class="mb">${body}</div>${foot?`<footer class="mf">${foot}</footer>`:''}`;
  $('#modalTitle').textContent=title;box.setAttribute('aria-labelledby','modalTitle');$('#mLayer').classList.add('show');document.body.classList.add('lock');
  setInert();
  if(!confirmation&&!pending)box.querySelector('button').focus({preventScroll:true});
}
function closeModal(){
  ++upSeq;if(draft)xbIconPicker.cancelDraft(draft);
  $('#mLayer').classList.remove('show');$('#mBox').replaceChildren();document.body.classList.remove('lock');setInert();
  if(opener?.isConnected&&!confirmation)opener.focus({preventScroll:true});opener=null;
}
function requestClose(){
  if(pending)return;
  readForm();
  const dirty=draft&&!same(payloadFor(draft),draft.baseline)||cardDraft&&(cardDraft.name.trim()!==cardDraft.baseline.name||cardDraft.img!==cardDraft.baseline.img||cardDraft.face!==cardDraft.baseline.face||cardDraft.processing||CARD_EXTRA_FIELDS.some(k=>cardExtraValue(cardDraft,k)!==cardDraft.baseline[k]));
  const close=()=>{closeModal();draft=cardDraft=ctx=cardCur=null};
  if(dirty)return confirmDo('放弃未保存的更改？','取消可回到编辑表单。',close);
  close();
}
function confirmDo(title,msg,task,stale=false,onError,extra='',{ok='确认',cancel='取消'}={}){
  if(confirmation||pending||!authed)return;
  confirmation={task,stale,onError,focus:document.activeElement,blocked:false,ok};
  $('#cExtra').innerHTML=extra;$('#cExtra').hidden=!extra;
  $('#cOk').textContent=ok;$('#cCancel').textContent=cancel;
  $('#cOk').disabled=false;$('#cCancel').disabled=false;
  $('#cOk').className=/删除|清除|放弃/.test(title)?'btn danger solid':'btn pri';
  $('#cTitle').textContent=title;$('#cBody').textContent=msg;$('#cError').textContent='';$('#cError').hidden=true;
  $('#cLayer').classList.add('show');setInert();($('#cExtra input')||$('#cCancel')).focus();
}
$('#cExtra').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input')){e.preventDefault();void submitConfirm()}});
function endConfirm(){
  const focus=confirmation?.focus;confirmation=null;
  $('#cLayer').classList.remove('show');$('#cExtra').replaceChildren();$('#cExtra').hidden=true;$('#cTitle').textContent='确认';$('#cBody').textContent='';$('#cError').textContent='';$('#cError').hidden=true;setInert();
  if(pending)return;
  if(focus?.isConnected)focus.focus({preventScroll:true});
  if(!document.activeElement||document.activeElement===document.body)($('#mBox button')||$('#view button')||$('#sideNav .on'))?.focus({preventScroll:true});
  if(authed&&$('#mLayer').classList.contains('show')&&!draft&&!cardDraft){
    if(ctx&&!byId(ctx)||cardCur&&!cardById(cardCur))closeModal();
    else if(ctx)openSub(ctx);else if(cardCur)cardDetail(cardCur);
  }
}
async function submitConfirm(){
  const action=confirmation;
  if(!action||action.blocked||pending)return;
  const ok=$('#cOk'),cancel=$('#cCancel');ok.disabled=cancel.disabled=true;ok.textContent='处理中…';
  const success=await writeJob(action.task,error=>{
    if(action.onError?.(error)){action.dismiss=true;return}
    const stale=action.stale&&(error.status===404||error.status===409);
    action.blocked=stale||uncertain(error);
    $('#cError').textContent=error.message+(stale?'。请关闭本提示，重新查看最新记录。':'');$('#cError').hidden=false;
    if(action.blocked)void refreshData();
  });
  ok.textContent=action.ok;ok.disabled=!!action.blocked;cancel.disabled=false;
  if(confirmation!==action)return;
  if(success||action.dismiss)endConfirm();else cancel.focus();
}
$('#cOk').addEventListener('click',submitConfirm);
$('#cCancel').addEventListener('click',()=>{if(!pending)endConfirm()});
const fxOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && 'animate' in Element.prototype;

/* 只在用户显式切换主导航或列表/日历方式时调用；不要放进 render() */
function fxView(){
  const el = document.getElementById('view');
  if (!el || !fxOK()) return;
  el.getAnimations().forEach(a => a.cancel());
  el.animate([{opacity:.4, transform:'translateY(4px)'}, {opacity:1, transform:'none'}],
             {duration:160, easing:'cubic-bezier(.2,.7,.3,1)'});
}

/* 只在翻月时调用；dir = -1 上月 / 1 下月。选日期、键盘移动不调用 */
function fxMonth(dir){
  const el = document.querySelector('.mc-grid');
  if (!el || !fxOK()) return;
  el.animate([{opacity:.5, transform:`translateX(${dir*8}px)`}, {opacity:1, transform:'none'}],
             {duration:180, easing:'cubic-bezier(.2,.7,.3,1)'});
}

function go(v){if(!Object.hasOwn(names,v)||confirmation||pending)return;const didSwitch=v!==view;if(didSwitch)clearBulk(true);closeModal();draft=cardDraft=ctx=cardCur=null;view=v;render({dropToken:didSwitch});if(didSwitch)fxView();window.scrollTo(0,0)}

const BUILTINS=[{"key": "video", "label": "影视", "svg": "<path d=\"M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z\" />\n  <path d=\"m6.2 5.3 3.1 3.9\" />\n  <path d=\"m12.4 3.4 3.1 4\" />\n  <path d=\"M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z\" />\n"}, {"key": "music", "label": "音乐", "svg": "<path d=\"M9 18V5l12-2v13\" />\n  <circle cx=\"6\" cy=\"18\" r=\"3\" />\n  <circle cx=\"18\" cy=\"16\" r=\"3\" />\n"}, {"key": "cloud", "label": "云存储", "svg": "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z\" />\n"}, {"key": "design", "label": "设计", "svg": "<circle cx=\"13.5\" cy=\"6.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"17.5\" cy=\"10.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"8.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />\n  <circle cx=\"6.5\" cy=\"12.5\" r=\".5\" fill=\"currentColor\" />\n  <path d=\"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z\" />\n"}, {"key": "domain", "label": "域名", "svg": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\" />\n  <path d=\"M2 12h20\" />\n"}, {"key": "server", "label": "服务器", "svg": "<rect width=\"20\" height=\"8\" x=\"2\" y=\"2\" rx=\"2\" ry=\"2\" />\n  <rect width=\"20\" height=\"8\" x=\"2\" y=\"14\" rx=\"2\" ry=\"2\" />\n  <line x1=\"6\" x2=\"6.01\" y1=\"6\" y2=\"6\" />\n  <line x1=\"6\" x2=\"6.01\" y1=\"18\" y2=\"18\" />\n"}, {"key": "fitness", "label": "健身", "svg": "<path d=\"M14.4 14.4 9.6 9.6\" />\n  <path d=\"M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z\" />\n  <path d=\"m21.5 21.5-1.4-1.4\" />\n  <path d=\"M3.9 3.9 2.5 2.5\" />\n  <path d=\"M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z\" />\n"}, {"key": "office", "label": "办公", "svg": "<path d=\"M12 12h.01\" />\n  <path d=\"M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2\" />\n  <path d=\"M22 13a18.15 18.15 0 0 1-20 0\" />\n  <rect width=\"20\" height=\"14\" x=\"2\" y=\"6\" rx=\"2\" />\n"}, {"key": "ai", "label": "AI", "svg": "<path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\" />\n  <path d=\"M20 3v4\" />\n  <path d=\"M22 5h-4\" />\n  <path d=\"M4 17v2\" />\n  <path d=\"M5 18H3\" />\n"}, {"key": "security", "label": "安全", "svg": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />\n  <path d=\"m9 12 2 2 4-4\" />\n"}, {"key": "learning", "label": "学习", "svg": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\" />\n  <path d=\"M22 10v6\" />\n  <path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\" />\n"}, {"key": "game", "label": "游戏", "svg": "<line x1=\"6\" x2=\"10\" y1=\"11\" y2=\"11\" />\n  <line x1=\"8\" x2=\"8\" y1=\"9\" y2=\"13\" />\n  <line x1=\"15\" x2=\"15.01\" y1=\"12\" y2=\"12\" />\n  <line x1=\"18\" x2=\"18.01\" y1=\"10\" y2=\"10\" />\n  <path d=\"M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z\" />\n"}, {"key": "life", "label": "生活", "svg": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\" />\n  <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\" />\n"}, {"key": "other", "label": "其他", "svg": "<path d=\"M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z\" />\n  <circle cx=\"7.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />\n"}, {"key": "brand-netflix", "label": "Netflix", "svg": "<path d=\"M5.398 0v.006c3.028 8.556 5.37 15.175 8.348 23.596 2.344.058 4.85.398 4.854.398-2.8-7.924-5.923-16.747-8.487-24zm8.489 0v9.63L18.6 22.951c-.043-7.86-.004-15.913.002-22.95zM5.398 1.05V24c1.873-.225 2.81-.312 4.715-.398v-9.22z\" />", "brand": true}, {"key": "brand-spotify", "label": "Spotify", "svg": "<path d=\"M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z\" />", "brand": true}, {"key": "brand-figma", "label": "Figma", "svg": "<path d=\"M45.5 129c11.9 0 21.5-9.6 21.5-21.5V86H45.5C33.6 86 24 95.6 24 107.5S33.6 129 45.5 129zm0 0\" fill=\"#0acf83\"/><path d=\"M24 64.5C24 52.6 33.6 43 45.5 43H67v43H45.5C33.6 86 24 76.4 24 64.5zm0 0\" fill=\"#a259ff\"/><path d=\"M24 21.5C24 9.6 33.6 0 45.5 0H67v43H45.5C33.6 43 24 33.4 24 21.5zm0 0\" fill=\"#f24e1e\"/><path d=\"M67 0h21.5C100.4 0 110 9.6 110 21.5S100.4 43 88.5 43H67zm0 0\" fill=\"#ff7262\"/><path d=\"M110 64.5c0 11.9-9.6 21.5-21.5 21.5S67 76.4 67 64.5 76.6 43 88.5 43 110 52.6 110 64.5zm0 0\" fill=\"#1abcfe\"/>", "brand": true}, {"key": "brand-notion", "label": "Notion", "svg": "<path d=\"M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z\" />", "brand": true}, {"key": "brand-github", "label": "GitHub", "svg": "<path d=\"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12\" />", "brand": true}, {"key": "brand-dropbox", "label": "Dropbox", "svg": "<path d=\"M6 1.807L0 5.629l6 3.822 6.001-3.822L6 1.807zM18 1.807l-6 3.822 6 3.822 6-3.822-6-3.822zM0 13.274l6 3.822 6.001-3.822L6 9.452l-6 3.822zM18 9.452l-6 3.822 6 3.822 6-3.822-6-3.822zM6 18.371l6.001 3.822 6-3.822-6-3.822L6 18.371z\" />", "brand": true}, {"key": "brand-youtube", "label": "YouTube", "svg": "<path d=\"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z\" />", "brand": true}, {"key": "brand-adobe", "label": "Adobe", "svg": "<path d=\"M13.966 22.624l-1.69-4.281H8.122l3.892-9.144 5.662 13.425zM8.884 1.376H0v21.248zm15.116 0h-8.884L24 22.624Z\" />", "brand": true}];
const BUILTIN_MAP=new Map(BUILTINS.map(x=>[x.key,x]));
// An API-saved key may arrive before the public catalog. Never derive a URL from a label or metadata URL.
const isLibraryKey=key=>typeof key==='string'&&/^lib-[a-z0-9][a-z0-9_-]{0,119}$/.test(key);
const libraryIconURL=key=>isLibraryKey(key)?`/assets/icons/${key.slice(4)}.svg`:'';
const catalogByKey=new Map();
const iconEntry=key=>BUILTIN_MAP.get(key)||catalogByKey.get(key);
function chosenIcon(s){return s.icon||{type:'builtin',key:'other'}}
function svcIcon(icon){
  const def=BUILTIN_MAP.get(icon?.key)||BUILTIN_MAP.get('other');
  let src=icon?.type==='builtin'?libraryIconURL(icon.key):'';
  if(icon?.type==='url'||icon?.type==='upload'){
    const raw=icon.src;
    if(typeof raw==='string')src=(IMG_OK.test(raw)&&raw.length<=175000)?raw
      : /^\/api\/subscriptions\/[1-9][0-9]*\/icon(?:\?v=[0-9]+)?$/.test(raw)?raw
      : icon.type==='url'?safeIconURL(raw):'';
  }
  const inner=src?`<img class="xb-ic xb-ic--img" alt="" referrerpolicy="no-referrer" loading="lazy" src="${esc(src)}">`:`<svg class="xb-ic" viewBox="${def.key==='brand-figma'?'0 0 128 128':'0 0 24 24'}" aria-hidden="true"><g ${def.brand?'fill="currentColor" stroke="none"':''}>${def.svg}</g></svg>`;
  return `<span class="svc-glyph" data-service="${src?'custom':def.key}" data-kind="${src?'image':def.brand?'brand':'category'}">${inner}</span>`;
}
document.addEventListener('error',e=>{if(e.target.matches?.('img.xb-ic--img')){const holder=document.createElement('span');holder.innerHTML=svcIcon({type:'builtin',key:'other'});const fallback=holder.firstElementChild;fallback.setAttribute('aria-label','原图未能加载');(e.target.closest('.svc-glyph')||e.target).replaceWith(fallback)}},true);
const statuses={soon:'临近到期',overdue:'已逾期',trial:'试用截止',paid:'已登记续费',normal:'其他到期'};
function eventStatus(s,date,paid){if(paid)return 'paid';if(s.type==='trial')return 'trial';const n=diff(today(),date);if(n<0&&s.type==='rec'&&s.mode==='manual')return 'overdue';return n>=0&&n<=7?'soon':'normal'}
function eventsForMonth(ym) {
  const result = new Map();
  if (typeof ym !== 'string' || ym.length !== 7 || !/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return result;
  const { y, m } = P(ym);
  // 与预览 validDate 的年份范围一致。
  if (y < 1970 || y > 2200) return result;

  const days = dim(y, m);
  const start = F(y, m, 1), end = F(y, m, days), now = today();
  const forecastOffset = now >= start && now < end ? diff(start, now) + 1 : 0;
  const byDay = new Map();
  function isDateString(day) {
    return typeof day === 'string' && day.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(day);
  }
  function inMonth(day) {
    return isDateString(day) && day >= start && day <= end;
  }
  function add(s, day, paid, projected, h) {
    let services = byDay.get(day);
    if (!services) byDay.set(day, services = new Map());
    const key = s.id ?? s;
    const existing = services.get(key);
    // 同服务同日：手动确认 > 当前到期 > 预测。
    if (existing && (projected || existing.paid || (!paid && !existing.projected))) return;
    services.set(key, { s, day, paid, projected, h, status: projected ? 'forecast' : eventStatus(s, day, paid) });
  }

  for (const s of Array.isArray(db?.subs) ? db.subs : []) {
    if (!s) continue;
    const due = s.due;
    const live = s.status === 'active' || s.status === undefined;
    const stop = s.endDate && isDateString(s.endDate) ? s.endDate : null;
    if (live && s.type !== 'life' && inMonth(due) && !(stop && due > stop)) add(s, due, false, false);
    if (Array.isArray(s.history)) {
      for (const h of s.history) {
        if (inMonth(h?.from)) add(s, h.from, true, false, h);
      }
    }

    if (!live || s.type !== 'rec' || now >= end || !isDateString(due) || due >= end || (stop && stop < start)) continue;
    const { unit, n } = s.cycle ?? {};
    if (!Number.isInteger(n) || n < 1 || n > 999) continue;
    const p = P(due);
    if (p.y < 1970 || p.y > 2200 || p.m < 1 || p.m > 12 || p.d < 1 || p.d > dim(p.y, p.m)) continue;

    if (unit === 'day' || unit === 'week') {
      const step = (unit === 'week' ? 7 : 1) * n;
      const from = diff(due, start);
      // 直接定位本月第一期，既不补过往期，也不逐期走到目标月。
      const earliest = Math.max(1, from + forecastOffset);
      const last = from + days - 1;
      for (let offset = Math.ceil(earliest / step) * step; offset <= last; offset += step) {
        const fday = F(y, m, offset - from + 1);
        if (!stop || fday <= stop) add(s, fday, false, true);
      }
    } else if (unit === 'month' || unit === 'year') {
      const delta = (y - p.y) * 12 + m - p.m;
      const step = (unit === 'year' ? 12 : 1) * n;
      if (delta <= 0 || delta % step !== 0) continue;
      const anchor = Number.isInteger(s.anchor) && s.anchor >= 1 && s.anchor <= 31
        ? s.anchor : (p.d === dim(p.y, p.m) ? 31 : p.d);
      const day = F(y, m, Math.min(anchor, days));
      if (day > now && (!stop || day <= stop)) add(s, day, false, true);
    }
  }

  for (const [day, services] of byDay) {
    const events = [...services.values()];
    events.sort((a, b) => a.paid - b.paid || String(a.s.name ?? '').localeCompare(String(b.s.name ?? ''), 'zh'));
    result.set(day, events);
  }
  return result;
}

function forecastTotals(eventsMap) {
  const now = today();
  const centsByCurrency = new Map();
  for (const events of eventsMap.values()) {
    for (const { s, day, paid } of events) {
      const quote=priceAt(s,day);
      // 历史记录只有确认日期，没有可用于预算或还原实际扣款的金额。
      if (paid || s.type !== 'rec' || day < now) continue;
      const currency = typeof quote.currency === 'string' ? quote.currency.trim().toUpperCase() : '';
      const amount = quote.amount;
      if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(amount) || amount < 0) continue;
      const cents = Math.round(amount * 100);
      if (!Number.isSafeInteger(cents)) continue;
      centsByCurrency.set(currency, (centsByCurrency.get(currency) ?? 0) + cents);
    }
  }
  return [...centsByCurrency].sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, cents]) => ({ currency, amount: cents / 100 }));
}

function firstCalDay(){const now=today(),m=eventsForMonth(now.slice(0,7));return [...m.keys()].sort().find(x=>x>=now)||now}
/* ===== 1. 名称后的预置图标建议（最多 2 个，仅点击采用） ===== */
function suggestionUI(keys){
  const list=(Array.isArray(keys)?keys:[]).filter(k=>iconEntry(k)).slice(0,2);
  if(!list.length)return '';
  return `<div class="xb-suggest" role="group" aria-label="按名称推荐的图标">
    <span class="xb-suggest__lbl">推荐图标</span>
    ${list.map(k=>{const d=iconEntry(k);return `<button type="button" class="xb-suggest__btn" data-suggest-key="${esc(d.key)}" aria-label="采用「${esc(d.label)}」图标">
      <span class="xb-suggest__ic">${svcIcon({type:'builtin',key:d.key})}</span>
      <span class="xb-suggest__name">${esc(d.label)}</span>
      <span class="xb-suggest__use">采用</span></button>`}).join('')}
  </div>`;
}

/* ===== 2. 月历：到期 / 已登记 / 预计 ===== */
function calPage(){
  const ST={...statuses,forecast:'预计到期'};
  const {y,m}=P(calDate),month=calDate.slice(0,7),start=F(y,m,1),
    offset=(new Date(start+'T00:00:00Z').getUTCDay()+6)%7,end=dim(y,m),
    now=today(),nowMonth=now.slice(0,7),days=eventsForMonth(month);
  /* 固定 6 周：前后补上相邻月份的日期（浅色、不可点），不留整行空白 */
  const prevEnd=dim(m===1?y-1:y,m===1?12:m-1),outCell=n=>'<span class="mc-d is-out" aria-hidden="true"><span class="mc-n">'+n+'</span></span>';
  const cells=Array.from({length:offset},(_,i)=>outCell(prevEnd-offset+1+i));
  for(let d=1;d<=end;d++){
    const day=F(y,m,d),events=days.get(day)||[],w=(offset+d-1)%7;
    const desc=events.map(v=>v.s.name+' '+ST[v.status]).join('、');
    const shown=events.length>3?events.slice(0,2):events;
    const cls=['mc-d',w>=5?'is-wkend':'',now===day?'is-today':'',calDate===day?'is-sel':'',events.length?'has-ev':''].filter(Boolean).join(' ');
    cells.push(`<button type="button" class="${cls}" data-cal="day" data-id="${day}" aria-pressed="${calDate===day}" ${now===day?'aria-current="date"':''} aria-label="${day} · ${esc(desc||'无记录')}" title="${esc(desc||day)}"><span class="mc-n">${d}</span><span class="mc-evs">${shown.map(e=>`<span class="mc-ev" data-status="${e.status}">${svcIcon(chosenIcon(e.s))}</span>`).join('')}${events.length>3?`<span class="mc-more">+${events.length-2}</span>`:''}</span></button>`);
  }
  for(let n=1;cells.length<42;n++)cells.push(outCell(n));
  let weeks='';
  for(let i=0;i<cells.length;i+=7){const row=cells.slice(i,i+7).join('');weeks+=`<div class="mc-week${row.includes('is-sel')?' has-sel':''}">${row}</div>`}

  const all=Array.from(days.values()).flat(),fc=all.filter(e=>e.projected).length,real=all.length-fc;
  const countTxt=(real||fc)?`${real} 项记录`+(fc?` · ${fc} 项预计`:''):'本月无到期';
  let summary='';
  if(month>nowMonth){
    const originalTotals=(forecastTotals(days)||[]).filter(t=>t&&Number(t.amount)>=0);
    const grouped=convertedTotals(Object.fromEntries(originalTotals.map(t=>[t.currency,t.amount])));
    const totals=Object.entries(grouped.totals).map(([currency,amount])=>({currency,amount}));
    const lbl=month===nowMonth?'本月剩余预计':`${m} 月预计`;
    summary=`<div class="mc-sum" aria-label="${esc(lbl)}"><span class="mc-sum__lbl">${esc(lbl)}</span>${totals.length?`<ul class="mc-sum__list">${totals.map(t=>`<li>${displayCur===t.currency&&originalTotals.some(x=>x.currency!==displayCur)?'≈ ':''}${moneyHTML(t.amount,t.currency)}</li>`).join('')}</ul>`:'<span class="mc-sum__empty">—</span>'}</div>`;
  }
  const selected=days.get(calDate)||[];
  const sfc=selected.filter(e=>e.projected).length;
  const item=({s,status,paid,projected,h,day})=>{
    const quote=priceAt(s,day),actual=paid&&h?.paid_amount!=null,amount=actual?Number(h.paid_amount):quote.amount,currency=actual?(h.paid_currency||s.currency):quote.currency;
    const meta=s.type==='rec'?cycLabel(s.cycle)+' · '+(s.mode==='manual'?'手动':'自动'):TYPES[s.type];
    return `<li><button type="button" class="xb-item svc-open ${projected?'is-forecast':''}" data-act="sub-open" data-id="${esc(s.id)}"><span class="xb-item__ic">${svcIcon(chosenIcon(s))}</span><span class="xb-item__main"><b class="xb-item__name">${esc(s.name)}</b><span class="xb-item__meta">${esc(meta)}</span></span><span class="xb-item__side"><b class="xb-item__amt">${esc(homeMoney(amount,currency))}</b>${paid?`<small>${actual?'实付':'标价'}</small>`:''}<span class="xb-tag" data-status="${status}">${ST[status]}</span></span></button></li>`;
  };
  const sd=P(calDate);
  const chev=d=>`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  return `<section class="mc" aria-label="到期月历">
  <header class="mc-h"><div class="mc-t"><h2>${y} 年 ${m} 月</h2><small>${countTxt}</small></div><div class="mc-nav"><button type="button" data-cal="prev" aria-label="上个月">${chev('M10 3.5L5.5 8l4.5 4.5')}</button><button type="button" class="mc-today" data-cal="today">今天</button><button type="button" data-cal="next" aria-label="下个月">${chev('M6 3.5L10.5 8 6 12.5')}</button></div></header>
  <div class="mc-wk" aria-hidden="true">${Array.from('一二三四五六日',(x,i)=>`<span${i>=5?' class="is-wkend"':''}>${x}</span>`).join('')}</div>
  <div class="mc-grid${calOpen?' is-open':''}">${weeks}</div>
  <button type="button" class="mc-fold" data-cal="fold" aria-expanded="${calOpen}">${calOpen?'收起':'展开整月'}</button>
  <div class="mc-day" aria-live="polite"><div class="mc-day__h"><b>${sd.m} 月 ${sd.d} 日 · 周${WD[new Date(utc(sd.y,sd.m-1,sd.d)).getUTCDay()]}</b><span>${selected.length?`${selected.length-sfc} 项记录${sfc?` · ${sfc} 项预计`:''}`:'无记录'}</span></div>
  ${selected.length?`<ul class="xb-list">${selected.map(item).join('')}</ul>`:'<p class="mc-empty">这天没有记录</p>'}</div>
  ${summary}
  <ul class="mc-legend" aria-label="日历标记"><li data-status="overdue">已逾期</li><li data-status="soon">临近到期</li><li data-status="trial">试用截止</li><li class="is-dim">淡色＝已续 / 预计</li></ul>
</section>`;
}

// Legacy aliases are retained, including traditional Chinese spelling.
const serviceLexicon={
 'brand-netflix':['netflix','网飞','網飛','奈飞','奈飛','奈菲'], 'brand-spotify':['spotify','声田','聲田'], 'brand-figma':['figma','figjam'], 'brand-notion':['notion','notion ai','notionai'], 'brand-github':['github','git hub','github copilot'], 'brand-dropbox':['dropbox','drop box'], 'brand-youtube':['youtube','you tube','油管'], 'brand-adobe':['adobe','creative cloud','photoshop','lightroom','illustrator','acrobat','奥多比','奧多比'],
 video:['影视','视频','影視','視頻','电影','電影','bilibili','哔哩哔哩','爱奇艺','腾讯视频','disney','disneyplus','hbo','hulu'], music:['音乐','音樂','music','网易云','tidal','音频'],cloud:['云盘','网盘','雲盤','网盘空间','云存储','icloud','onedrive','google drive'],design:['设计','設計','绘图','素材','sketch','canva'],domain:['域名','domain','域名续费','namecheap','namesilo'],server:['服务器','伺服器','vps','hosting','hetzner','digitalocean','racknerd','linode'],fitness:['健身','运动','健身房','gym','fitness'],office:['办公','辦公','office','microsoft 365','microsoft365','workspace','文档'],ai:['人工智能','chatgpt','openai','claude','gemini','perplexity','ai'],security:['密码','密碼','安全','证书','證書','ssl','1password','bitwarden','proton vpn'],learning:['学习','學習','课程','课程会员','coursera','duolingo','读书','阅读'],game:['游戏','遊戲','game','steam','xbox','playstation'],life:['生活','家政','家庭宽带','物业']};
const iconGroups={popular:'热门',ai:'AI',media:'媒体',work:'办公',cloud:'云',dev:'开发',other:'其他'};
const oldGroups={video:'media',music:'media',cloud:'cloud',design:'work',domain:'dev',server:'cloud',fitness:'other',office:'work',ai:'ai',security:'dev',learning:'other',game:'media',life:'other',other:'other',
  'brand-netflix':'media','brand-spotify':'media','brand-figma':'work','brand-notion':'work','brand-github':'dev','brand-dropbox':'cloud','brand-youtube':'media','brand-adobe':'work'};
// First existing key wins for alternative slugs supplied by the local library.
const featuredIcons=[['lib-chatgpt','lib-openai'],['lib-claude','lib-anthropic'],['lib-googlegemini','lib-gemini'],['lib-deepseek'],['lib-perplexity'],['lib-cursor'],['lib-githubcopilot'],['lib-mistralai','lib-mistral'],['lib-openrouter'],['lib-xai','lib-grok'],['lib-midjourney'],
  ['brand-netflix'],['brand-spotify'],['brand-youtube'],['lib-bilibili'],['lib-neteasecloudmusic','lib-neteasecloudmusiccn'],['lib-disneyplus'],['brand-notion'],['brand-figma'],['brand-adobe'],['lib-canva'],['brand-github'],['brand-dropbox'],['lib-icloud'],['lib-googledrive'],['lib-microsoftonedrive','lib-onedrive'],['ai'],['video'],['music'],['cloud'],['office'],['server']];
const aiAliases=[
  [['lib-chatgpt','lib-openai'],['chatgpt','chat gpt','gpt','gpt plus','gpt4','gpt5','欧喷艾']],
  [['lib-openai','lib-chatgpt'],['openai','open ai']],
  [['lib-claude','lib-anthropic'],['claude','anthropic','克劳德','克勞德']],
  [['lib-googlegemini','lib-gemini'],['gemini','google gemini','谷歌双子座','雙子座','双子座']],
  [['lib-deepseek'],['deepseek','deep seek','深度求索']],
  [['lib-perplexity'],['perplexity','perplexity ai','困惑度']],
  [['lib-cursor'],['cursor','cursor ai','光标编辑器']],
  [['lib-githubcopilot','brand-github'],['github copilot','copilot']],
  [['lib-kimi','lib-moonshotai','lib-moonshot'],['kimi','月之暗面','月之暗面 kimi']],
  [['lib-doubao','lib-bytedance'],['豆包','doubao']],
  [['lib-qwen','lib-alibabacloud'],['qwen','通义千问','通義千問','千问']],
  [['lib-mistralai','lib-mistral'],['mistral','mistral ai','le chat']],
  [['lib-xai','lib-grok'],['xai','grok']],
  [['lib-neteasecloudmusic','lib-neteasecloudmusiccn'],['网易云','网易云音乐','網易雲音樂']],
  [['lib-bilibili'],['哔哩哔哩','嗶哩嗶哩','b站']]
];
const normIconText=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function indexIcon(entry,aliases){
  const names=[...new Set([entry.label,...aliases,...(isLibraryKey(entry.key)?[entry.key.slice(4)]:[])].map(normIconText).filter(Boolean))];
  return {...entry,names,compactNames:names.map(x=>x.replaceAll(' ',''))};
}
const oldIcons=BUILTINS.map(x=>indexIcon({key:x.key,label:x.label,group:oldGroups[x.key]},serviceLexicon[x.key]||[]));
let catalogState='idle',catalogPromise=null,catalogIcons=[],popularIcons=[],allIcons=oldIcons;
function setIconCatalog(raw){
  if(!Array.isArray(raw)||!raw.length)throw new Error('invalid catalog');
  const rows=new Map();
  for(const x of raw){
    if(!isLibraryKey(x?.key)||rows.has(x.key)||typeof x.label!=='string'||!x.label.trim()||x.label.length>120||x.group==='popular'||!Object.hasOwn(iconGroups,x.group)||!Array.isArray(x.aliases))continue;
    rows.set(x.key,{key:x.key,label:x.label.trim(),group:x.group,aliases:x.aliases.filter(a=>typeof a==='string'&&a.length<=120).slice(0,64)});
  }
  if(!rows.size)throw new Error('empty catalog');
  for(const [keys,aliases] of aiAliases){
    const row=keys.map(k=>rows.get(k)).find(Boolean);
    if(row)row.aliases.push(...aliases);
  }
  for(const x of rows.values())catalogByKey.set(x.key,indexIcon(x,x.aliases));
  catalogIcons=[...catalogByKey.values()];allIcons=[...oldIcons,...catalogIcons];
  indexPopularIcons();
}
function indexPopularIcons(){
  const byKey=new Map(allIcons.map(x=>[x.key,x]));
  popularIcons=featuredIcons.map(choices=>choices.map(k=>byKey.get(k)).find(Boolean)).filter(Boolean);
}
indexPopularIcons();
function loadIconCatalog(retry){
  if(catalogPromise)return catalogPromise;
  if(catalogState==='ready'||(catalogState==='failed'&&!retry))return null;
  catalogState='loading';
  const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),7500);
  catalogPromise=fetch('/assets/icons/catalog.json',{mode:'same-origin',credentials:'same-origin',redirect:'error',referrerPolicy:'same-origin',cache:retry?'reload':'default',signal:controller.signal})
    .then(r=>{if(!r.ok)throw new Error('catalog unavailable');return r.json()})
    .then(raw=>{setIconCatalog(raw);catalogState='ready'})
    .catch(()=>{catalogState='failed'})
    .finally(()=>{clearTimeout(timeout);catalogPromise=null});
  return catalogPromise;
}
function suggestedKeys(name,current){
  const text=normIconText(String(name||''));if(!text)return [];
  const compact=text.replaceAll(' ',''), surrounded=` ${text} `, currentLabel=iconEntry(current?.key)?.label;
  const found=[];
  for(const entry of allIcons){
    if(entry.key===current?.key||(currentLabel&&normIconText(currentLabel)===normIconText(entry.label)))continue;
    let best=0;
    for(let i=0;i<entry.names.length;i++){
      const word=entry.names[i], flat=entry.compactNames[i];
      let score=0;
      if(word===text||flat===compact)score=150;
      else if(surrounded.includes(` ${word} `))score=105;
      else if(/[\u3400-\u9fff]/u.test(word)&&word.length>=2&&text.includes(word))score=95;
      else if(flat.length>=3&&text.startsWith(word)&&/^[0-9\u3400-\u9fff]/u.test(text.slice(word.length)))score=88;
      else if(compact.length>=3&&flat.startsWith(compact))score=48;
      if(score)best=Math.max(best,score+Math.min(word.length,18));
    }
    if(best)found.push([entry,best+(entry.key.startsWith('brand-')?34:isLibraryKey(entry.key)?32:0)]);
  }
  found.sort((a,b)=>b[1]-a[1]||a[0].label.localeCompare(b[0].label,'zh-CN'));
  const hit=[], labels=new Set();
  for(const [entry,score] of found){
    if(hit.length===2||score<found[0][1]-45)break;
    const label=normIconText(entry.label);if(labels.has(label))continue;
    labels.add(label);hit.push(entry.key);
  }
  return hit;
}
function updateSuggestions(){
  const input=$('#subForm [name="name"]'),zone=$('#svc-suggestion');if(!input||!zone||!draft)return;
  const keys=suggestedKeys(input.value,draft.icon), stamp=keys.join('|');
  if(zone.dataset.keys!==stamp){
    const focused=zone.contains(document.activeElement)?document.activeElement.dataset.suggestKey:null;
    zone.innerHTML=suggestionUI(keys);zone.dataset.keys=stamp;zone.hidden=!keys.length;
    if(focused)([...zone.querySelectorAll('[data-suggest-key]')].find(b=>b.dataset.suggestKey===focused)||input).focus({preventScroll:true});
  }
}
let suggestionTimer;
function scheduleSuggestions(e){
  if(!e.target.matches?.('#subForm [name=name]')||e.isComposing||!draft)return;
  const d=draft,input=e.target;clearTimeout(suggestionTimer);
  suggestionTimer=setTimeout(()=>{if(draft===d&&input.isConnected){updateSuggestions();if(input.value.trim())xbIconPicker.warm(d)}},160);
}
document.addEventListener('input',scheduleSuggestions);
document.addEventListener('compositionend',scheduleSuggestions);
document.addEventListener('click',e=>{
  const b=e.target.closest?.('#subForm [data-suggest-key]');if(!b||!draft||pending)return;
  const entry=iconEntry(b.dataset.suggestKey);
  if(entry&&xbIconPicker.adopt(draft,entry.key)){toast('已采用 '+entry.label+' 图标');$('#subForm [name=name]')?.focus({preventScroll:true})}
});

/* 与现有脚本同作用域：依赖 BUILTINS、svcIcon、esc、draft。 */
function safeIconURL(value) {
  if (typeof value !== 'string') return '';
  const raw = value.trim(), auth = /^https:\/\/([^/?#]+)/i.exec(raw)?.[1];
  if (raw.length > 2048 || !auth || /[@%]/.test(auth) || /[\\\u0000-\u0020\u007f-\u009f]/.test(raw)) return '';
  try {
    const u = new URL(raw), h = u.hostname;
    if (u.origin === location.origin || u.protocol !== 'https:' || u.username || u.password || u.port || h.length > 253 ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(h) ||
        /(?:^|\.)(?:localhost|localdomain|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|alt|arpa)$/.test(h) ||
        /(?:^|\.)(?:localhost|localdomain)\./.test(h) || /(?:^|\.)(?:nip\.io|xip\.io|sslip\.io|localtest\.me|lvh\.me|vcap\.me|localhost\.direct|traefik\.me)$/.test(h) ||
        /\.svgz?(?:\/|$)/i.test(decodeURIComponent(u.pathname)) || /^(?:svgz?|image\/svg\+xml)$/i.test(u.searchParams.get('format') || '')) return '';
    const path=decodeURIComponent(u.pathname);
    if(/[\\%?#;\u0000-\u001f\u007f-\u009f]/.test(path)||/\/(?:[^/]*[-_])?(?:token|secret|password|credential|api[-_]?key|access[-_]?key|signature|authorization|session|auth|jwt)(?:[=/]|$)/i.test(path))return '';
    for (const [key] of u.searchParams) {
      const k = key.toLowerCase().replace(/[-_\[\].]/g, '');
      if (/^(?:xamz|xgoog|awsaccesskeyid|googleaccessid|oauth|saml)/.test(k) || /(?:password|passwd|credential|token|secret|session|signature|apikey|accesskey|authorization|authcode)/.test(k) ||
          /^(?:auth|code|sig|jwt|ticket|key|policy|sso|login|user|username|pass|pwd|sid)$/.test(k)) return '';
    }
    u.hash = '';
    return u.href.length <= 2048 ? u.href : '';
  } catch (_) { return ''; }
}

const xbIconPicker = (() => {
  const drafts = new WeakMap(), tabs = [['builtin','内置'], ['upload','上传'], ['url','网址']];
  const maxBytes = 5 * 1024 * 1024, maxHTML = 192 * 1024;
  const common = ['/favicon.ico','/favicon.png','/apple-touch-icon.png','/apple-touch-icon-precomposed.png'];
  const preserved = '原图未更改。';
  const error = text => new Error(text);
  const aborted = () => new DOMException('已取消', 'AbortError');
  let seq = 0;
  const linked = icon => icon?.type === 'url' && !!safeIconURL(icon.src);
  const root = s => document.querySelector('#subForm #' + s.id);
  const owns = (d, s) => draft === d && !!root(s);
  function state(d) {
    if (!drafts.has(d)) drafts.set(d, { id:'xb-iconpick-' + ++seq, tab:tabs.some(t => t[0] === d.icon?.type) ? d.icon.type : 'builtin',
      url:linked(d.icon) ? safeIconURL(d.icon.src) : '', status:{}, job:null, pick:null, lastImage:null, libGroup:'popular', libQuery:'', libPage:0, libTimer:0 });
    return drafts.get(d);
  }
  const iconHTML = icon => icon && !linked(icon) ? svcIcon(icon) : '';
  const libDesktop=matchMedia('(min-width:600px)');
  let observed=null;
  const libObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    if(!observed||!entries.some(e=>e.target===observed.target&&e.isIntersecting))return;
    const {d,s}=observed;stopObserving(d,s);requestLibrary(d,s);
  }):null;
  function stopObserving(d,s){
    if(observed?.d===d&&observed.s===s){libObserver?.unobserve(observed.target);observed=null}
  }
  function mountLibrary(d,s){
    if(!owns(d,s)||s.tab!=='builtin')return;
    paintLibrary(d,s);
    if(catalogState==='loading')requestLibrary(d,s);
    if(catalogState==='idle'){
      const target=root(s).querySelector('.lib-tools');
      if(!libObserver){requestLibrary(d,s);return}
      if(observed?.target===target)return;
      if(observed)stopObserving(observed.d,observed.s);
      observed={d,s,target};libObserver.observe(target);
    }
  }
  function requestLibrary(d,s,retry=false){
    if(!owns(d,s))return;
    stopObserving(d,s);
    const load=loadIconCatalog(retry);
    if(!load||s.libAwait===load)return;
    s.libAwait=load;
    if(s.tab==='builtin')paintLibrary(d,s);
    void load.then(()=>{
      if(s.libAwait===load)s.libAwait=null;
      if(!owns(d,s))return;
      if(s.tab==='builtin')paintLibrary(d,s);
      const label=d.icon?.type==='builtin'&&iconEntry(d.icon.key)?.label;
      const name=root(s).querySelector('[data-xb-current-name]');
      if(label&&name)name.textContent='当前图标：'+label;
      updateSuggestions();
    });
  }
  function libraryHTML(s){
    const id=s.id;
    return `<div class="lib-tools">
      <input type="search" class="lib-search" id="${id}-search" aria-label="搜索图标名称或别名" data-lib-query maxlength="80" autocomplete="off" placeholder="搜索名称或别名，如 ChatGPT、网易云" value="${esc(s.libQuery)}" aria-controls="${id}-results">
      <div class="lib-filters" role="group" aria-label="图标分类">${Object.entries(iconGroups).map(([k,label])=>`<button type="button" class="lib-group" data-group="${k}" data-lib-group="${k}" aria-pressed="${!s.libQuery&&s.libGroup===k}">${label}</button>`).join('')}</div>
    </div>
    <div data-lib-status role="status"></div>
    <div id="${id}-results" data-lib-results class="lib-grid" role="group" aria-label="本页图标" hidden></div>
    <div class="lib-pager" data-lib-pager hidden><button type="button" data-lib-page="-1" aria-controls="${id}-results">上一页</button><span class="lib-count" data-lib-count role="status"></span><button type="button" data-lib-page="1" aria-controls="${id}-results">下一页</button></div>`;
  }
  function browseIcons(query,group){
    if(!query){
      if(group==='popular')return popularIcons;
      const lead=popularIcons.filter(x=>x.group===group);
      const keys=new Set(lead.map(x=>x.key));
      return [...lead,...allIcons.filter(x=>x.group===group&&!keys.has(x.key))];
    }
    const parts=query.split(' '),compact=parts.join('');
    const hits=[];
    for(const x of allIcons){
      const score=x.names.includes(query)||x.compactNames.includes(compact)?3
        : x.names.some(n=>n.startsWith(query))||x.compactNames.some(n=>n.startsWith(compact))?2
        : parts.every(p=>x.names.some(n=>n.includes(p)))||x.compactNames.some(n=>n.includes(compact))?1:0;
      if(score)hits.push([x,score]);
    }
    return hits.sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
  }
  const skeleton=Array.from({length:12},()=>'<span class="lib-entry is-skel"><span class="lib-mark"></span><span class="lib-label"></span></span>').join('');
  function paintLibrary(d,s){
    if(!owns(d,s)||s.tab!=='builtin')return;
    const r=root(s), grid=r.querySelector('[data-lib-results]'),pager=r.querySelector('[data-lib-pager]'),status=r.querySelector('[data-lib-status]');
    const query=normIconText(s.libQuery), size=libDesktop.matches?36:24;
    const key=JSON.stringify([query,s.libGroup,catalogState]);
    if(s.libResultKey!==key){s.libResultKey=key;s.libMatches=browseIcons(query,s.libGroup)}
    const items=s.libMatches, pageCount=Math.max(1,Math.ceil(items.length/size));
    s.libPage=Math.max(0,Math.min(pageCount-1,s.libPage));
    const count=items.length, loading=catalogState==='loading',failed=catalogState==='failed';
    const marker=JSON.stringify([key,s.libPage,size]);
    for(const el of r.querySelectorAll('[data-lib-group]'))el.setAttribute('aria-pressed',String(!query&&el.dataset.libGroup===s.libGroup));
    if(grid.dataset.render===marker)return;
    const active=document.activeElement,restoreKey=grid.contains(active)&&active.dataset.libKey;
    const retry='<button type="button" data-lib-retry>重试</button>';
    grid.dataset.render=marker;
    if(loading){
      status.className='lib-feedback';status.textContent='正在加载品牌图标库…';
    }else if(failed&&count){
      status.className='lib-feedback is-error';status.innerHTML='品牌图标库加载失败，仍可使用原内置图标。 '+retry;
    }else if(failed){
      status.className='lib-status is-error';status.innerHTML='<span>品牌图标库加载失败</span>'+retry;
    }else if(!count){
      status.className='lib-status';status.innerHTML=query?`<span>没有找到「${esc(s.libQuery.trim())}」。也可改用上传或网址。</span><button type="button" data-lib-clear>清除搜索</button>`:'<span>此分类暂无图标，可改用上传或网址。</span>';
    }else{status.className='';status.textContent=''}
    grid.hidden=!loading&&!count;
    if(loading){grid.setAttribute('aria-hidden','true');grid.innerHTML=skeleton}
    else{
      grid.removeAttribute('aria-hidden');
      grid.innerHTML=items.slice(s.libPage*size,(s.libPage+1)*size).map(entry=>{
        const selected=d.icon?.type==='builtin'&&d.icon.key===entry.key;
        return `<button type="button" class="lib-entry" data-lib-key="${esc(entry.key)}" aria-pressed="${selected}" title="${esc(entry.label)}"><span class="lib-mark">${svcIcon({type:'builtin',key:entry.key})}</span><span class="lib-label">${esc(entry.label)}</span></button>`;
      }).join('');
    }
    pager.hidden=loading||!count;
    const desc=pageCount===1?`共 ${count} 个`:`第 ${s.libPage+1}/${pageCount} 页 · 共 ${count} 个`;
    pager.querySelector('[data-lib-count]').textContent=desc;
    pager.querySelector('[data-lib-page="-1"]').disabled=s.libPage===0;
    pager.querySelector('[data-lib-page="1"]').disabled=s.libPage+1>=pageCount;
    if(restoreKey)([...grid.querySelectorAll('[data-lib-key]')].find(b=>b.dataset.libKey===restoreKey)||r.querySelector('[data-lib-query]')).focus({preventScroll:true});
  }
  function clearLibraryQuery(d,s){
    clearTimeout(s.libTimer);s.libQuery='';s.libPage=0;
    root(s).querySelector('[data-lib-query]').value='';paintLibrary(d,s);requestLibrary(d,s);
  }
  function queueLibrarySearch(d,s,value,immediate=false){
    clearTimeout(s.libTimer);s.libQuery=value;s.libPage=0;
    const run=()=>{if(owns(d,s)){paintLibrary(d,s);requestLibrary(d,s)}};
    if(immediate)run();else s.libTimer=setTimeout(run,200);
  }
  function showLibraryTop(r){
    const panel=r.querySelector('[data-xb-panel="builtin"]'),box=r.closest('#mBox');
    if(box&&panel)box.scrollBy(0,panel.getBoundingClientRect().top-box.getBoundingClientRect().top-(box.querySelector('.mh')?.offsetHeight||0));
  }
  libDesktop.addEventListener('change',()=>{
    const s=draft&&drafts.get(draft);if(s&&owns(draft,s)){s.libPage=0;paintLibrary(draft,s)}
  });
  function extras(d, s) {
    const label = d.icon?.type === 'builtin' ? (iconEntry(d.icon.key)?.label||(isLibraryKey(d.icon.key)?'已保存的品牌图标':'')) : '';
    const activeLink = linked(d.icon);
    const current = activeLink ? '联网图标' + (s.lastImage?.url === d.icon.src ? '（显示时联网）' : '（编辑时不自动加载）') :
      d.icon?.type === 'upload' ? '本地上传' : d.icon?.type === 'url' ? '已缓存，可离线显示' : label || '未设置，将使用默认图标';
    const p = s.pick?.tab === s.tab ? s.pick : null, status = s.status[s.tab];
    return `<div class="xb-iconpick__current"><span data-xb-current>${iconHTML(d.icon)}</span><span data-xb-current-name>当前图标：${esc(current)}</span></div>
      ${p ? `<div class="xb-iconpick__result"><span class="xb-iconpick__thumb" data-xb-preview>${iconHTML(p.icon)}</span><div>
        ${p.image ? '浏览器能显示，但无法跨域读取，不能本地缓存。保存后显示此图会联网；也可先下载图片再上传。' : '已处理为 96 × 96，可离线显示。'}
        <div class="xb-iconpick__actions"><button type="button" class="btn ghost sm" data-xb-use>${p.image ? '使用联网图标' : '使用此图标'}</button>
        <button type="button" class="btn ghost sm" data-xb-discard>放弃预览</button>${p.image ? '<button type="button" class="btn ghost sm" data-xb-upload>改用上传</button>' : ''}</div></div></div>` : ''}
      <p class="xb-iconpick__status" role="status"${status?.bad ? ' data-bad' : ''}>${esc(status?.text || '')}</p>`;
  }
  function attach(d, s) {
    if (!owns(d, s)) return;
    const r = root(s);
    if (s.lastImage?.url === d.icon?.src && s.lastImage?.image) r.querySelector('[data-xb-current]')?.append(s.lastImage.image);
    if (s.pick?.tab === s.tab && s.pick.image) r.querySelector('[data-xb-preview]')?.append(s.pick.image);
  }
  function paint(d, s, focus) {
    if (!owns(d, s)) return;
    const r = root(s);
    for (const t of r.querySelectorAll('[data-xb-tab]')) {
      const selected = t.dataset.xbTab === s.tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
    }
    for (const p of r.querySelectorAll('[data-xb-panel]')) p.hidden = p.dataset.xbPanel !== s.tab;
    for (const b of r.querySelectorAll('[data-lib-key]')) b.setAttribute('aria-pressed',String(d.icon?.type==='builtin'&&d.icon.key===b.dataset.libKey));
    r.querySelector('[data-xb-extras]').innerHTML = extras(d,s);
    const prev = document.getElementById('edIconPrev');
    if (prev) prev.innerHTML = svcIcon(d.icon || {type:'builtin',key:'other'});
    attach(d,s);
    if (focus) r.querySelector(focus)?.focus({preventScroll:true});
  }
  function html(d) {
    const s = state(d), id = s.id;
    const panel = tab => `role="tabpanel" id="${id}-panel-${tab}" aria-labelledby="${id}-tab-${tab}" data-xb-panel="${tab}"${s.tab === tab ? '' : ' hidden'}`;
    if (s.pick?.image || s.lastImage) queueMicrotask(() => attach(d,s));
    queueMicrotask(() => mountLibrary(d,s));
    return `<fieldset class="xb-iconpick full" id="${id}"><legend>图标</legend>
      <div class="xb-iconpick__tabs" role="tablist" aria-label="图标来源">${tabs.map(([tab,label]) => `<button type="button" role="tab" id="${id}-tab-${tab}" aria-controls="${id}-panel-${tab}" aria-selected="${s.tab === tab}" tabindex="${s.tab === tab ? 0 : -1}" data-xb-tab="${tab}">${label}</button>`).join('')}</div>
      <div ${panel('builtin')}>${libraryHTML(s)}</div>
      <div ${panel('upload')}><label for="${id}-file">选择本地图片</label><input id="${id}-file" data-xb-file type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="${id}-upload-help"><p class="xb-iconpick__help" id="${id}-upload-help">PNG / JPEG / WebP，最多 5 MB；会裁切为正方形并压缩。</p></div>
      <div ${panel('url')}><label for="${id}-url">公开图片或服务主页网址</label><div class="xb-iconpick__urlrow"><input id="${id}-url" data-xb-url type="text" inputmode="url" maxlength="2048" autocomplete="off" spellcheck="false" placeholder="https://example.com" value="${esc(s.url)}" aria-describedby="${id}-url-help"><button type="button" class="btn ghost sm" data-xb-extract>提取图标</button></div><p class="xb-iconpick__help" id="${id}-url-help">不要填写私密页面或认证链接。点击「提取图标」才会联网。</p></div>
      <div data-xb-extras>${extras(d,s)}</div></fieldset>`;
  }
  function match(e) {
    const d = draft, s = d && drafts.get(d);
    return s && e.target.closest?.('#subForm .xb-iconpick')?.id === s.id ? [d,s] : null;
  }
  function cancel(s) {
    if (!s.job) return;
    delete s.status[s.job.tab];
    s.job.controller.abort();
    s.job = null;
  }
  function updateURL(d, s, value) {
    if (s.url === value) return;
    s.url = value;
    if (s.job?.tab === 'url') cancel(s);
    if (s.pick?.tab === 'url') s.pick = null;
    delete s.status.url;
    paint(d,s);
  }
  function switchTab(d, s, tab) {
    s.tab = tab;
    paint(d,s,`[data-xb-tab="${tab}"]`);
    if(tab==='builtin')mountLibrary(d,s);
  }
  function startURL(d,s) {
    const field = root(s).querySelector('[data-xb-url]');
    updateURL(d,s,field.value);
    const url = safeIconURL(s.url);
    if (!url) {
      s.status.url = {bad:true, text:'请输入不含认证的公开 HTTPS 网页或图片网址；不支持内网、IP 或 SVG。' + preserved};
      paint(d,s);
      return;
    }
    field.value = s.url = url;
    start(d,s,'url',signal => discover(url,signal));
  }
  document.addEventListener('click', e => {
    const m = match(e), b = e.target.closest?.('button');
    if (!m || !b) return;
    const [d,s] = m;
    if (b.dataset.libKey) selectBuiltin(d,s,b.dataset.libKey);
    else if (b.dataset.libGroup) {
      s.libGroup=b.dataset.libGroup;clearLibraryQuery(d,s);
    } else if (b.dataset.libPage) {
      s.libPage+=Number(b.dataset.libPage);paintLibrary(d,s);
      root(s).querySelector('[data-lib-query]').focus({preventScroll:true});
      showLibraryTop(root(s));
    } else if (b.hasAttribute('data-lib-clear')) {
      clearLibraryQuery(d,s);root(s).querySelector('[data-lib-query]').focus({preventScroll:true});
    } else if (b.hasAttribute('data-lib-retry')) {
      root(s).querySelector('[data-lib-query]').focus({preventScroll:true});
      requestLibrary(d,s,true);
    } else if (b.hasAttribute('data-xb-tab')) switchTab(d,s,b.dataset.xbTab);
    else if (b.hasAttribute('data-xb-extract')) startURL(d,s);
    else if (b.hasAttribute('data-xb-use') && s.pick?.tab === s.tab) {
      const {icon,image} = s.pick;
      d.icon = icon;
      s.pick = null;
      s.lastImage = image ? {url:icon.src,image} : null;
      s.status[s.tab] = {text:image ? '已选联网图标，可改用上传；保存订阅后生效。' : '已更改草稿图标，保存订阅后生效。'};
      paint(d,s,s.tab === 'url' ? '[data-xb-url]' : '[data-xb-file]');updateSuggestions();
    } else if (b.hasAttribute('data-xb-discard') || b.hasAttribute('data-xb-upload')) {
      if (s.pick?.tab === s.tab) s.pick = null;
      s.status[s.tab] = {text:preserved};
      if (b.hasAttribute('data-xb-upload')) switchTab(d,s,'upload');
      else paint(d,s,s.tab === 'url' ? '[data-xb-url]' : '[data-xb-file]');
    }
  });
  document.addEventListener('input', e => {
    if (e.target.hasAttribute?.('data-lib-query')&&!e.isComposing) {const m=match(e);if(m)queueLibrarySearch(...m,e.target.value);return}
    if (!e.target.hasAttribute?.('data-xb-url')) return;
    const m = match(e);
    if (m) updateURL(...m,e.target.value);
  });
  document.addEventListener('compositionend',e=>{if(e.target.hasAttribute?.('data-lib-query')){const m=match(e);if(m)queueLibrarySearch(...m,e.target.value)}});
  document.addEventListener('change', e => {
    const m = match(e);
    if (!m) return;
    const [d,s] = m, t = e.target;
    if (t.hasAttribute('data-xb-file') && t.files?.length) {
      const file = t.files[0];
      t.value = '';
      start(d,s,'upload',async signal => {
        if (!file.size || file.size > maxBytes) throw error('请选择不超过 5 MB 的 PNG、JPEG 或 WebP 文件。');
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (signal.aborted) throw aborted();
        return {icon:{type:'upload',src:await localImage(bytes,signal,true)}};
      });
    }
  });
  document.addEventListener('keydown', e => {
    const m = match(e);
    if (!m) return;
    const [d,s] = m;
    if(e.key==='Enter'&&e.target.hasAttribute('data-lib-query')&&!e.isComposing){e.preventDefault();queueLibrarySearch(d,s,e.target.value,true);return}
    if (e.key === 'Enter' && e.target.hasAttribute('data-xb-url') && !e.isComposing) { e.preventDefault(); startURL(d,s); }
    else if (e.target.hasAttribute('data-xb-tab') && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) {
      e.preventDefault();
      const i = tabs.findIndex(t => t[0] === s.tab), n = tabs.length;
      switchTab(d,s,tabs[e.key === 'Home' ? 0 : e.key === 'End' ? n-1 : (i + n + (e.key === 'ArrowLeft' ? -1 : 1)) % n][0]);
    }
  });
  async function start(d,s,tab,work) {
    cancel(s);
    if (s.pick) delete s.status[s.pick.tab];
    s.pick = null;
    const controller = new AbortController(), {signal} = controller, job = {tab,controller};
    s.job = job;
    const active = () => owns(d,s) && s.job === job;
    const frame = root(s)?.closest('#mBox') || root(s)?.closest('#subForm')?.parentNode;
    const observer = new MutationObserver(() => { if (!active()) controller.abort(); });
    if (frame) observer.observe(frame,{childList:true});
    const timer = setTimeout(() => controller.abort(),tab === 'url' ? 12000 : 8000);
    const timeout = tab === 'url' ? '提取超时，请试用图片直链或上传。' : '图片处理超时，请尝试尺寸更小的图片。';
    const stopped = new Promise((_,reject) => signal.addEventListener('abort',() => reject(error(timeout)),{once:true}));
    s.status[tab] = {text:tab === 'url' ? '正在提取图标…' : '正在处理图片…'};
    paint(d,s);
    try {
      const pick = await Promise.race([work(signal),stopped]);
      if (active() && !signal.aborted) {
        s.pick = {...pick,tab};
        s.status[tab] = {text:'请确认预览，再使用此图标。'};
      }
    } catch (e) {
      if (active()) s.status[tab] = {bad:true,text:(signal.aborted ? timeout : e.message || '读取失败，请试用本地上传。') + preserved};
    } finally {
      clearTimeout(timer);
      observer.disconnect();
      if (active()) { s.job = null; paint(d,s); }
      else if (s.job === job) s.job = null;
    }
  }

  // 校验可读位图的真实头部和像素，避免将未知文件或超大图送给解码器。
  function header(b, upload) {
    const v = new DataView(b.buffer,b.byteOffset,b.length);
    const ascii = (p,s) => [...s].every((c,i) => b[p+i] === c.charCodeAt(0));
    if (b.length >= 33 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a && v.getUint32(8) === 13 && ascii(12,'IHDR')) return ['png',v.getUint32(16),v.getUint32(20)];
    if (b.length >= 4 && b[0] === 255 && b[1] === 216) {
      for (let p = 2; p + 3 < b.length;) {
        if (b[p++] !== 255) break;
        while (b[p] === 255) p++;
        const t = b[p++];
        if (t === 217 || t === 218 || p + 2 > b.length) break;
        if (t === 1 || (t >= 208 && t <= 215)) continue;
        const len = v.getUint16(p);
        if (len < 2 || p + len > b.length) break;
        if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(t) && len >= 8) return ['jpeg',v.getUint16(p+5),v.getUint16(p+3)];
        p += len;
      }
    }
    if (b.length >= 25 && ascii(0,'RIFF') && ascii(8,'WEBP')) {
      if (b.length >= 30 && ascii(12,'VP8X')) return ['webp',1+b[24]+256*b[25]+65536*b[26],1+b[27]+256*b[28]+65536*b[29]];
      if (b.length >= 30 && ascii(12,'VP8 ') && b[23] === 0x9d && b[24] === 1 && b[25] === 0x2a) return ['webp',v.getUint16(26,true)&0x3fff,v.getUint16(28,true)&0x3fff];
      if (ascii(12,'VP8L') && b[20] === 0x2f) { const n = v.getUint32(21,true); return ['webp',(n&0x3fff)+1,((n>>>14)&0x3fff)+1]; }
    }
    if (!upload && b.length >= 13 && (ascii(0,'GIF87a') || ascii(0,'GIF89a'))) return ['gif',v.getUint16(6,true),v.getUint16(8,true)];
    if (!upload && b.length >= 22 && v.getUint16(0,true) === 0 && v.getUint16(2,true) === 1) {
      const count = v.getUint16(4,true), first = 6 + 16*count;
      if (!count || count > 64 || first > b.length) return null;
      for (let p = 6; p < first; p += 16) {
        const size = v.getUint32(p+8,true), start = v.getUint32(p+12,true);
        if (size < 12 || start < first || start + size > b.length) return null;
        if (v.getUint32(start) === 0x89504e47) {
          if (size < 33 || !ascii(start+12,'IHDR') || !validSize(v.getUint32(start+16),v.getUint32(start+20))) return null;
        } else {
          const dib = v.getUint32(start,true);
          if (dib === 12) {
            if (!validSize(v.getUint16(start+4,true),v.getUint16(start+6,true))) return null;
          } else if (dib < 40 || dib > size || !validSize(v.getInt32(start+4,true),Math.abs(v.getInt32(start+8,true)))) return null;
        }
      }
      return ['x-icon',256,256];
    }
    return null;
  }
  const validSize = (w,h) => w > 0 && h > 0 && w <= 4096 && h <= 4096 && w*h <= 12*1024*1024;
  function readImage(url,signal) {
    return new Promise((resolve,reject) => {
      if (signal.aborted) return reject(aborted());
      const img = new Image();
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      function done(err) {
        signal.removeEventListener('abort',onAbort);
        img.onload = img.onerror = null;
        if (err) { img.removeAttribute('src'); reject(err); }
        else resolve(img);
      }
      const onAbort = () => done(aborted());
      img.onload = () => done(validSize(img.naturalWidth,img.naturalHeight) ? null : error('图片像素过大，请改用较小图片。'));
      img.onerror = () => done(error('无法解码或加载此图片。'));
      signal.addEventListener('abort',onAbort,{once:true});
      img.src = url;
    });
  }
  async function localImage(bytes,signal,upload = false) {
    const fmt = header(bytes,upload);
    if (!fmt) throw error(upload ? '文件内容不是受支持的 PNG、JPEG 或 WebP 图片。' : '不是可缓存的位图格式。');
    if (!validSize(fmt[1],fmt[2])) throw error('图片尺寸过大，请改用边长不超过 4096 像素的较小图片。');
    const url = URL.createObjectURL(new Blob([bytes],{type:'image/'+fmt[0]}));
    try {
      const img = await readImage(url,signal), canvas = document.createElement('canvas');
      canvas.width = canvas.height = 96;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw error('浏览器无法处理图片，请尝试其他浏览器。');
      const w = img.naturalWidth, h = img.naturalHeight, n = Math.min(w,h);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img,(w-n)/2,(h-n)/2,n,n,0,0,96,96);
      const webp = canvas.toDataURL('image/webp',0.86);
      return webp.startsWith('data:image/webp;base64,') ? webp : canvas.toDataURL('image/png');
    } finally { URL.revokeObjectURL(url); }
  }

  async function bounded(parent, ms, work) {
    if (parent.aborted) throw aborted();
    const c = new AbortController(), abort = () => c.abort();
    const timer = setTimeout(abort,ms);
    parent.addEventListener('abort',abort,{once:true});
    try { return await work(c.signal); }
    finally { clearTimeout(timer); parent.removeEventListener('abort',abort); }
  }
  const cancelBody = response => response.body?.cancel().catch(() => {});
  async function body(response,max,prefix = false) {
    if (!response.body || (!prefix && Number(response.headers.get('content-length')) > max)) {
      cancelBody(response); throw error('图片文件超过 5 MB 或没有可读取的数据。');
    }
    const reader = response.body.getReader(), parts = [];
    let length = 0;
    try {
      while (true) {
        const {done,value} = await reader.read();
        if (done) break;
        const n = Math.min(value.length,max-length);
        if (n < value.length && !prefix) throw error('图片文件超过 5 MB。');
        parts.push(value.subarray(0,n));
        length += n;
        if (prefix && length === max) break;
      }
    } finally { reader.cancel().catch(() => {}); }
    const out = new Uint8Array(length);
    let i = 0;
    for (const p of parts) { out.set(p,i); i += p.length; }
    return out;
  }
  function unescapeAttr(text) {
    const names = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'};
    return text.replace(/&(#(?:x[\da-f]{1,6}|\d{1,7})|amp|quot|apos|lt|gt);/gi,(_,k) => {
      if (k[0] !== '#') return names[k.toLowerCase()];
      const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2),16) : Number(k.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd';
    });
  }
  function declaredIcons(html,url) {
    // 仅扫描文本，不创建远端 DOM；不会触发 HTML 中的任何子资源。
    const page = new URL(url), choices = [];
    let base = url, baseSeen = false;
    const lower = html.replace(/[A-Z]/g,c => c.toLowerCase());
    const resolve = (raw,from) => {
      try { const link = safeIconURL(new URL(raw,from).href); return link && new URL(link).origin === page.origin ? link : ''; }
      catch (_) { return ''; }
    };
    for (let i = 0; (i = html.indexOf('<',i)) >= 0;) {
      if (html.startsWith('<!--',i)) {
        const end = html.indexOf('-->',i+4);
        if (end < 0) break;
        i = end + 3;
        continue;
      }
      const tag = /^(\/?)([a-z][\w:-]*)(?=[\s/>])/i.exec(html.slice(i+1,i+128));
      if (!tag) { i++; continue; }
      const t = tag[2].toLowerCase(), from = i + 1 + tag[0].length;
      let cursor = from, quote = '';
      for (; cursor < html.length; cursor++) {
        const c = html[cursor];
        if (quote) { if (c === quote) quote = ''; }
        else if (c === '"' || c === "'") quote = c;
        else if (c === '<' || c === '>') break;
      }
      if (cursor === html.length) break;
      if (html[cursor] === '<') { i = cursor; continue; }
      i = cursor + 1;
      if (tag[1]) continue;
      if (/^(script|style|template|title|noscript|textarea|xmp|iframe|svg|object)$/.test(t)) {
        let p = i;
        do { p = lower.indexOf('</'+t,p); if (p < 0) break; p += t.length + 2; } while (!/[\s>]/.test(lower[p] || ''));
        const end = p < 0 ? -1 : lower.indexOf('>',p);
        if (end < 0) break;
        i = end + 1;
        continue;
      }
      if (cursor - from > 8192 || !['link','meta','base'].includes(t)) continue;
      const a = Object.create(null);
      for (const x of html.slice(from,cursor).matchAll(/([^\s=/'"<>]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
        const k = x[1].toLowerCase();
        if (!(k in a)) a[k] = unescapeAttr(x[2] ?? x[3] ?? x[4] ?? '').trim();
      }
      if (t === 'base') {
        if (!baseSeen && a.href) { baseSeen = true; base = resolve(a.href,url) || url; }
      } else if (choices.length < 30 && !/svg/i.test(a.type || '')) {
        const rel = (a.rel || '').toLowerCase().split(/\s+/);
        if (t === 'link' && a.href && rel.includes('icon')) choices.push([0,a.href]);
        else if (t === 'link' && a.href && rel.some(r => /^apple-touch-icon(?:-precomposed)?$/.test(r))) choices.push([1,a.href]);
        else if (t === 'meta' && a.content && /^og:image(?::(?:url|secure_url))?$/i.test(a.property || a.name || '')) choices.push([2,a.content]);
      }
    }
    return [...new Set(choices.sort((a,b) => a[0]-b[0]).map(v => resolve(v[1],base)).filter(Boolean))].slice(0,4);
  }
  const fetchOpts = (mode,signal) => ({mode,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
  const rasterPath = url => /\.(?:ico|png|jpe?g|webp|gif|avif|bmp)$/i.test(new URL(url).pathname);
  async function inspect(url,signal,page = false) {
    return bounded(signal,2600,async request => {
      let r;
      try { r = await fetch(url,{...fetchOpts('cors',request),cache:'no-store'}); }
      catch (_) { return {opaque:!request.aborted}; }
      if (!r.ok) { cancelBody(r); return {}; }
      const type = r.headers.get('content-type') || '', isHTML = /^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type);
      if (/svg/i.test(type) || (isHTML && !page)) { cancelBody(r); return {}; }
      try {
        if (isHTML) {
          let decoder;
          try { decoder = new TextDecoder(/charset\s*=\s*["']?([-\w]+)/i.exec(type)?.[1] || 'utf-8'); }
          catch (_) { decoder = new TextDecoder(); }
          return {links:declaredIcons(decoder.decode(await body(r,maxHTML,true)),url)};
        }
        const b = await body(r,maxBytes);
        if (!header(b,false)) {
          if (page && !rasterPath(url)) {
            const text = new TextDecoder().decode(b.subarray(0,maxHTML));
            if (/<(?:!doctype\s+html|html|head|meta|link)\b/i.test(text)) return {links:declaredIcons(text,url)};
          }
          return {};
        }
        return {pick:{icon:{type:'url',src:await localImage(b,request)}}};
      } catch (e) { return {why:e.message}; }
    });
  }
  async function embed(url,signal) {
    // 无 CORS 时浏览器只允许被动 img。无法读取响应、响应大小或跳转目标；只试无参数位图路径。
    if (!safeIconURL(url) || !rasterPath(url) || new URL(url).search) return null;
    try {
      const image = await bounded(signal,2400,request => readImage(url,request));
      image.className = 'xb-ic xb-ic--img';
      return {icon:{type:'url',src:url},image};
    } catch (_) { return null; }
  }
  async function discover(url,signal) {
    const first = await inspect(url,signal,true);
    if (first.pick) return first.pick;
    if (signal.aborted) throw aborted();
    if (first.why && rasterPath(url)) throw error(first.why + ' 请改用较小图片或上传。');
    if (first.opaque && rasterPath(url)) {
      const direct = await embed(url,signal);
      if (direct) return direct;
    }
    const seen = new Set([url]), site = new URL(url).origin;
    for (const group of [first.links || [], common.map(path => site+path)]) {
      if (signal.aborted) throw aborted();
      const links = group.filter(link => !seen.has(link));
      links.forEach(link => seen.add(link));
      if (!links.length) continue;
      const checks = await Promise.all(links.map(link => inspect(link,signal)));
      const cached = checks.find(c => c.pick);
      if (cached) return cached.pick;
      const pictures = await Promise.all(links.map((link,i) => checks[i].opaque ? embed(link,signal) : null));
      const visible = pictures.find(Boolean);
      if (visible) return visible;
    }
    throw error('未找到可用图标（可能被跨域、重定向或外链限制）。请填公开位图直链，或下载图片后上传。');
  }
  function selectBuiltin(d,s,key){
    if(!owns(d,s)||!iconEntry(key))return false;
    cancel(s);s.pick=s.lastImage=null;s.status={};d.icon={type:'builtin',key};
    s.status[s.tab]={text:'已更改草稿图标，保存订阅后生效。'};
    paint(d,s);updateSuggestions();return true;
  }
  return {html,rasterHeader:header,
    adopt(d,key){const s=drafts.get(d);return !!s&&selectBuiltin(d,s,key)},
    warm(d){const s=drafts.get(d);if(s&&owns(d,s))requestLibrary(d,s)},
    cancelDraft(d){const s=drafts.get(d);if(s){cancel(s);clearTimeout(s.libTimer);s.lastImage=null;s.pick=null;stopObserving(d,s)}}};
})();

function iconPickerHTML(draft) { return xbIconPicker.html(draft); }

let calDate=firstCalDay(), calOpen=false;
document.addEventListener('click',event=>{const b=event.target.closest('[data-cal]');if(!b||!authed||view!=='subs')return;const a=b.dataset.cal;
  if(a==='day')calDate=b.dataset.id;else if(a==='today')calDate=today();else if(a==='fold')calOpen=!calOpen;
  else if(a==='prev'||a==='next'){const p=P(calDate),dt=new Date(Date.UTC(p.y,p.m-1+(a==='prev'?-1:1),1));calDate=F(dt.getUTCFullYear(),dt.getUTCMonth()+1,Math.min(p.d,dim(dt.getUTCFullYear(),dt.getUTCMonth()+1)))}
  else return;
  render();if(a==='next'||a==='prev')fxMonth(a==='prev'?-1:1);
  document.querySelector(a==='day'?`[data-cal="day"][data-id="${calDate}"]`:`[data-cal="${a}"]`)?.focus({preventScroll:true})});

function render({dropToken=false}={}){
  if(!authed)return;
  const nav=Object.entries(names).map(([k,n])=>`<button type="button" class="${k===view?'on':''}" data-act="go" data-id="${k}"${k===view?' aria-current="page"':''}>${ICON[k]}<span>${n}</span></button>`).join('');
  const keepToken=(!dropToken&&view==='remind')?$('#tgTok'):null;
  const active=document.activeElement, currentNav=active?.closest('nav')?.id, wasToken=active===keepToken;
  $('#sideNav').innerHTML=nav;$('#tabNav').innerHTML=nav;
  const current={subs:'subscriptions',stats:'subscriptions',cards:'cards',remind:'telegram'}[view];
  const others=Array.from(failed,key=>reads[key]).join('、');
  const warning=others?`<div class="note warn" role="status">暂时无法读取${esc(others)}。 ${btn('重新读取','refresh')}</div>`:'';
  const loading=!loaded.has(current)&&!failed.has(current)?`<div class="note info" role="status">正在读取${reads[current]}…</div>`:'';
  const head=(title,act='',count='')=>'<header class="vh"><div class="vh-t"><h1>'+esc(title)+'</h1>'+(count!==''?'<span class="vh-count">'+esc(count)+'</span>':'')+'</div>'+(act?'<div class="vh-act">'+act+'</div>':'')+'</header>';
  const plus='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const add='<button type="button" class="btn pri add" data-act="sub-new" data-id="" title="新建订阅（N）">'+plus+'<span>新建订阅</span></button>';
  const addCard='<button type="button" class="btn pri add" data-act="card-new" data-id="">'+plus+'<span>添加卡片</span></button>';
  const notes=warning+loading;
  const subsOK=loaded.has('subscriptions');
  const content=view==='subs'?head('我的订阅',subsOK?fxPicker()+add:'',subsOK?db.subs.filter(s=>s.status!=='archived').length:'')+notes
      +(subsOK?subsView():'')
    :view==='stats'?(()=>{const body=subsOK?statsView():'';return head('支出统计',subsOK?statPick+statModePicker():'')+notes+body})()
    :view==='cards'?head('银行卡包',loaded.has('cards')?addCard:'',loaded.has('cards')?db.cards.length:'')+notes+(loaded.has('cards')?cardsView():''):head('提醒与数据')+notes+tgView()+(subsOK?dataPanel():'');
  $('#view').innerHTML=content;
  if(keepToken&&$('#tgTok')){$('#tgTok').replaceWith(keepToken);if(wasToken)keepToken.focus({preventScroll:true})}
  if(currentNav)document.getElementById(currentNav)?.querySelector('.on')?.focus({preventScroll:true});
  setInert();
}
function resetWorkspace(keep){
  const wasToken=!!$('#tgTok')?.value;
  readForm();
  resuming=keep&&(draft||cardDraft)?(draft?'subscription':'card'):null;
  authed=false;++epoch;++readSeq;
  $('#app').hidden=true;
  if($('#tgTok'))$('#tgTok').value='';
  if(draft)xbIconPicker.cancelDraft(draft);
  endConfirm();closeModal();
  if(cardDraft)cardDraft.processing=false;
  if(!resuming)draft=cardDraft=null;
  clearBulk(true);ctx=cardCur=null;db.subs=[];db.cards=[];serverDay=null;loaded.clear();failed.clear();tg=null;tgMsg=null;tgErr='';
  if(!keep){tgOwnerDraft=null;view='subs';calOpen=false;calDate=today();Object.assign(filt,filterDefaults)}
  $('#view').replaceChildren();$('#sideNav').replaceChildren();$('#tabNav').replaceChildren();
  clearTimeout(timer);$('#toast').textContent='';$('#toast').classList.remove('show');
  return wasToken;
}
function loginScreen(note=''){
  $('#sessionStatus').hidden=true;$('#app').hidden=true;$('#login').hidden=false;
  const pass=$('#lPw');pass.type='password';pass.value='';$('#pwToggle').textContent='显示';
  $('#loginNote').textContent=note;$('#loginNote').hidden=!note;$('#loginErr').textContent='';
  window.scrollTo(0,0);pass.focus({preventScroll:true});
}
function expireSession(){
  const wasToken=resetWorkspace(true);
  loginScreen('会话已过期，请用当前密码重新登录。'+(resuming?'登录后可继续编辑未提交的内容。':'')+(wasToken?'为保护令牌，需重新输入令牌。':''));
}
function statusScreen(text, retry=false){
  $('#login').hidden=true;$('#app').hidden=true;$('#sessionStatus').hidden=false;
  $('#sessionText').textContent=text;$('#sessionRetry').hidden=!retry;
  if(retry)$('#sessionRetry').focus();
}
async function enter(){
  authed=true;++epoch;$('#sessionStatus').hidden=true;$('#login').hidden=true;$('#app').hidden=false;
  render();await refreshData();
  if(!authed)return;
  if(!resuming&&view==='subs'){calDate=firstCalDay();render()}
  const restore=resuming;resuming=null;
  if(restore==='subscription'&&draft){showForm();toast('已恢复订阅草稿，请核对后保存。')}
  else if(restore==='card'&&cardDraft){cardEditor();toast('已恢复卡片草稿，请核对后保存。')}
  if(displayCur)void loadFX();followSubLink();
}
async function checkSession(){
  statusScreen('正在检查登录状态…');
  try{const data=await api('session');if(data.authenticated===true)await enter();else loginScreen()}
  catch(error){statusScreen(error.message,true)}
}
async function logout(){
  if(pending)return;
  logoutPending=true;resetWorkspace(false);statusScreen('正在退出登录…');
  try{const data=await api('logout','POST',{});if(data.authenticated!==false)throw new Error();logoutPending=false;loginScreen()}
  catch{statusScreen('未能确认服务器已退出。本页已清除私人内容，请重试退出。',true)}
}
$('#sessionRetry').addEventListener('click',()=>{void (logoutPending?logout():checkSession())});
$('#pwToggle').addEventListener('click',()=>{const e=$('#lPw');e.type=e.type==='password'?'text':'password';$('#pwToggle').textContent=e.type==='password'?'显示':'隐藏'});
$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault();const submit=e.currentTarget.querySelector('button[type=submit]'),pass=$('#lPw');
  if(submit.disabled)return;
  if(!pass.value){$('#loginErr').textContent='请输入密码。';return pass.focus()}
  submit.disabled=true;pass.readOnly=true;$('#loginErr').textContent='';
  try{
    const data=await api('login','POST',{password:pass.value});
    if(data.authenticated!==true)throw new Error('未能确认登录。');
    pass.value='';pass.type='password';await enter();
  }catch(error){$('#loginErr').textContent=error.message;pass.value='';pass.focus()}
  finally{submit.disabled=false;pass.readOnly=false}
});
document.addEventListener('input',e=>{if(authed&&e.target.id==='tgUid')tgOwnerDraft=e.target.value});
document.addEventListener('submit',e=>{
  const run={subForm:saveForm,cardForm:saveCard,budgetForm:saveBudgets,tgForm:()=>saveTelegram('save')}[e.target.id];
  if(!run)return;e.preventDefault();if(authed&&!pending&&!confirmation)run();
});
document.addEventListener('click',e=>{
  if(e.target.closest('.bulk-pick'))return;
  const b=e.target.closest('[data-act]');if(!b||!authed||pending||confirmation)return;
  const a=b.dataset.act,id=b.dataset.id||'';
  if(a==='go')return go(id);
  if(a==='logout')return void logout();
  if(a==='refresh')return void refreshData();
  if(a==='close')return requestClose();
  if(a.startsWith('stat-')||a==='budget-edit')return statAction(a,id);
  if(a.startsWith('data-')||a==='imp-go')return dataAction(a);
  if(a.startsWith('sub-'))subAction(a,id,b);
  else if(a.startsWith('card-'))cardAction(a,id,b);
  else if(a.startsWith('tg-'))tgAction(a,id,b);
});
document.addEventListener('keydown',e=>{
  const c=$('#cLayer').classList.contains('show'),m=$('#mLayer').classList.contains('show');
  if(!c&&!m||e.defaultPrevented)return;
  if(e.key==='Escape'){e.preventDefault();if(!pending){if(c)endConfirm();else requestClose()}return}
  if(e.key==='Tab'){
    const els=[...(c?$('#cLayer'):$('#mBox')).querySelectorAll('button,input,select,textarea,[tabindex]')].filter(x=>!x.disabled&&x.tabIndex>=0&&x.getClientRects().length);
    if(els.length&&((e.shiftKey&&document.activeElement===els[0])||(!e.shiftKey&&document.activeElement===els.at(-1)))){e.preventDefault();els[e.shiftKey?els.length-1:0].focus()}
  }
});
/* 快捷键：/ 搜索订阅，N 新建订阅（无弹层、未在输入框中） */
document.addEventListener('keydown',e=>{
  if(!authed||pending||confirmation||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
  if($('#mLayer').classList.contains('show')||e.target.closest?.('input,textarea,select,[contenteditable="true"],[role=listbox],[role=combobox],[role=dialog],[aria-expanded="true"]')||document.querySelector('.xp-panel:not([hidden])'))return;
  if(e.key==='/'){if(view!=='subs')go('subs');const q=$('#subQ');if(q){e.preventDefault();q.focus();q.select()}}
  else if((e.key==='n'||e.key==='N')&&loaded.has('subscriptions')){e.preventDefault();openEditor(null)}
});
let lastRefresh=0;
function onWake(){
  if(!authed||pending||document.hidden||$('#mLayer').classList.contains('show')||confirmation||Date.now()-lastRefresh<5000)return;
  lastRefresh=Date.now();void refreshData();
}
window.addEventListener('focus',onWake);
document.addEventListener('visibilitychange',onWake);
/* 续簿 · xp-quiet-panel / v1 · Claude Opus 5.5 */
;(() => {
  const viewRoot = document.getElementById('view');
  const box = document.getElementById('mBox');
  const modalLayer = document.getElementById('mLayer');
  const confirmLayer = document.getElementById('cLayer');
  const selectLabels = {type:'类型', preset:'周期', cu:'单位', mode:'续费方式', channel:'付款渠道', cardId:'关联卡（可空）'};
  const filterLabels = {type:'筛选类型', mode:'筛选续费方式', sort:'排序'};
  const SELECT = '#view .toolbar select[data-f],#subForm select,#detCard,#cardLinkSel,#displayCurrency';
  const CURRENCY = '#subForm input[name="currency"]';
  const DATE = '#subForm input[type="date"]';
  const FILE = '#cardFile,input[data-xb-file]';
  const sources = [SELECT,CURRENCY,DATE,FILE].join(',');
  const seen = new WeakMap();
  const panel = document.createElement('div');
  panel.id = 'xp-panel';
  panel.className = 'xp-panel';
  panel.tabIndex = -1;
  const topLayer = typeof panel.showPopover === 'function';
  if (topLayer) panel.setAttribute('popover', 'manual');
  let current = null, nextId = 0, frame = 0;
  const svg = (d, cls = '') => `<svg class="xp-ico${cls ? ' '+cls : ''}" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  const chevron = svg('M4 6l4 4 4-4', 'xp-chev');
  const check = svg('M3.5 8.5l3 3 6-7', 'xp-opt__check');
  const prev = svg('M10 3.5L5.5 8l4.5 4.5'), next = svg('M6 3.5L10.5 8 6 12.5');
  const coins = '<svg class="xp-ico xp-combo__glyph" viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="4.5" rx="5" ry="2"/><path d="M3 4.5V8c0 1.1 2.2 2 5 2s5-.9 5-2V4.5M3 8v3.5c0 1.1 2.2 2 5 2s5-.9 5-2V8"/></svg>';
  const calendar = '<svg class="xp-ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="3.5" width="11" height="10" rx="1.5"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/></svg>';
  const currencyCodes = [['CNY','人民币'],['USD','美元'],['EUR','欧元'],['JPY','日元'],['HKD','港币'],['GBP','英镑']];
  const focus = el => el?.focus({preventScroll:true});
  const swallow = e => {e.preventDefault();e.stopPropagation()};
  const visible = el => !!(el?.isConnected && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  function scrollPanel(el) {
    if (!el) return;
    const a = panel.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top < a.top + 4) panel.scrollTop += r.top - a.top - 4;
    else if (r.bottom > a.bottom - 4) panel.scrollTop += r.bottom - a.bottom + 4;
  }
  function usable(o) {
    return visible(o.anchor) && (!box.contains(o.anchor) || modalLayer.classList.contains('show')) &&
      !confirmLayer.classList.contains('show') && (box.contains(o.anchor) || !modalLayer.classList.contains('show'));
  }
  function place() {
    const o = current;
    if (!o) return;
    if (!usable(o)) return close();
    const r = o.anchor.getBoundingClientRect(), vv = window.visualViewport;
    const x = vv?.offsetLeft || 0, y = vv?.offsetTop || 0;
    const vw = Math.min(vv?.width || Infinity, document.documentElement.clientWidth);
    const vh = vv?.height || window.innerHeight;
    const pad = 8, gap = 4, right = x + vw - pad, bottom = y + vh - pad;
    if (r.bottom <= y || r.top >= y + vh) return close(box.contains(o.anchor) && panel.contains(document.activeElement));
    if (box.contains(o.anchor)) {
      const topEdge = box.querySelector('.mh')?.getBoundingClientRect().bottom;
      const bottomEdge = box.querySelector('.mf')?.getBoundingClientRect().top;
      if (r.bottom <= topEdge || r.top >= bottomEdge) return close();
    }
    const w = Math.min(Math.max(r.width, o.minWidth), vw - 2*pad);
    const style = panel.style;
    style.width = `${w}px`;
    style.left = `${Math.min(Math.max(r.left,x+pad),right-w)}px`;
    const need = panel.scrollHeight + 2;
    const below = bottom - r.bottom - gap, above = r.top - y - pad - gap;
    const down = below >= Math.min(need,240) || below >= above;
    const max = Math.min(vh - 2*pad,Math.max(down ? below : above,Math.min(need,160)));
    const h = Math.min(need,max);
    style.maxHeight = `${max}px`;
    style.top = `${Math.max(y+pad,Math.min(down ? r.bottom+gap : r.top-gap-h,bottom-h))}px`;
    panel.dataset.side = down ? 'down' : 'up';
  }
  function schedulePlace() {
    if (current && !frame) frame = requestAnimationFrame(() => {frame=0;place()});
  }
  function close(back = false) {
    const o = current;
    if (!o) return;
    current = null;
    o.control.setAttribute('aria-expanded','false');
    o.control.removeAttribute('aria-activedescendant');
    o.control.removeAttribute('aria-controls');
    o.toggle?.setAttribute('aria-expanded','false');
    o.toggle?.removeAttribute('aria-controls');
    panel.classList.remove('is-in');
    panel.removeAttribute('data-open');
    if (topLayer && panel.matches(':popover-open')) panel.hidePopover();
    panel.replaceChildren();
    panel.remove();
    if (back && usable(o)) focus(o.control);
  }
  function open(o) {
    if (current === o) return;
    close();
    if (!usable(o)) return;
    current = o;
    panel.className = `xp-panel xp-panel--${o.kind}`;
    panel.removeAttribute('role');
    panel.removeAttribute('aria-label');
    const host = topLayer && box.contains(o.anchor) ? box : document.body;
    host.append(panel);
    o.draw();
    o.control.setAttribute('aria-expanded','true');
    o.control.setAttribute('aria-controls',o.kind === 'date' ? panel.id : 'xp-listbox');
    o.toggle?.setAttribute('aria-expanded','true');
    o.toggle?.setAttribute('aria-controls','xp-listbox');
    panel.setAttribute('data-open','');
    if (topLayer) panel.showPopover();
    place();
    requestAnimationFrame(() => {if (current === o) panel.classList.add('is-in')});
  }
  function field(source, kind, fallback) {
    const id = `xp-control-${++nextId}`;
    const orig = source.closest('label.f');
    const root = document.createElement('div');
    root.className = `${orig?.className || ''} xp-field${source.closest('.toolbar') ? ' xp-field--compact' : ''}`.trim();
    root.dataset.xp = kind;
    let label;
    if (orig) {
      const title = orig.querySelector(':scope > span');
      label = kind === 'currency' ? document.createElement('label') : title || document.createElement('span');
      if (kind === 'currency') {
        label.textContent = title?.textContent || fallback;
        if (title) title.replaceWith(label);
        label.htmlFor = id;
      }
      if (!label.parentNode) orig.prepend(label);
      root.append(...orig.childNodes);
      orig.replaceWith(root);
    } else {
      label = document.createElement('span');
      label.classList.add('xp-label--sr');
      label.textContent = fallback;
      source.before(root);
      root.append(label,source);
    }
    label.classList.add('xp-label');
    label.id = `${id}-lbl`;
    return {id,root,label};
  }
  function triggerFor(source, f, date) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = date ? 'xp-trigger xp-trigger--date' : 'xp-trigger';
    button.id = f.id;
    button.disabled = source.disabled;
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-haspopup',date ? 'dialog' : 'listbox');
    button.setAttribute('aria-labelledby',`${f.label.id} ${button.id}`);
    if (!date) button.setAttribute('role','combobox');
    button.innerHTML = `${date ? calendar : ''}<span class="xp-trigger__text"></span>${date ? '' : chevron}`;
    source.before(button);
    source.hidden = true;
    source.tabIndex = -1;
    source.setAttribute('aria-hidden','true');
    source.setAttribute('data-xp-source','');
    return button;
  }
  const selectionKey = el => el.id ? '#'+el.id : el.dataset.f ? `select[data-f="${el.dataset.f}"]` : `#subForm [name="${el.name}"]`;
  function commit(source, value, control, sync) {
    const changed = source.value !== value;
    const selector = selectionKey(source);
    const host = box.contains(source) ? box : viewRoot;
    const scroller = box.contains(source) ? box : null;
    const offset = scroller?.scrollTop;
    source.value = value;
    sync?.();
    close(true);
    if (!changed) return;
    source.dispatchEvent(new Event('input',{bubbles:true}));
    source.dispatchEvent(new Event('change',{bubbles:true}));
    if (!source.isConnected) {
      const replacement = host.querySelector(selector);
      if (replacement) {
        const dest = enhance(replacement)?.control;
        if (scroller && dest) {
          scroller.scrollTop = offset;
          focus(dest);
          const r = dest.getBoundingClientRect();
          const top = box.querySelector('.mh')?.getBoundingClientRect().bottom;
          const bottom = box.querySelector('.mf')?.getBoundingClientRect().top;
          if (r.top < top || r.bottom > bottom) dest.scrollIntoView({block:'center',behavior:'instant'});
        } else focus(dest);
      }
    } else if (document.activeElement !== control && usable({anchor:control})) focus(control);
  }
  function list(o, items, label, currency) {
    const attrs = currency ? 'aria-label="推荐币种"' : `aria-labelledby="${label}"`;
    panel.innerHTML = `<ul class="xp-list" role="listbox" id="xp-listbox" ${attrs}></ul>`;
    const ul = panel.firstChild;
    items.forEach((it,i) => {
      const row = document.createElement('li');
      row.className = `xp-opt${currency ? ' xp-opt--cur' : ''}`;
      row.id = `xp-opt-${i}`;
      row.dataset.i = i;
      row.setAttribute('role','option');
      row.setAttribute('aria-selected',String(it.selected));
      if (it.disabled) row.setAttribute('aria-disabled','true');
      row.innerHTML = `${currency ? '<span class="xp-opt__code"></span>' : ''}<span class="xp-opt__text"></span>${check}`;
      const text = row.querySelector('.xp-opt__text');
      text.textContent = it.label;
      text.title = it.label;
      if (currency) row.firstChild.textContent = it.value;
      ul.append(row);
    });
    o.items = items;
    o.rows = Array.from(ul.children);
  }
  function mark(o,index,scroll=true) {
    o.active = index;
    o.rows.forEach((row,i) => row.classList.toggle('is-active',i===index));
    const row = o.rows[index];
    if (row) {
      o.control.setAttribute('aria-activedescendant',row.id);
      if (scroll) scrollPanel(row);
    } else o.control.removeAttribute('aria-activedescendant');
  }
  function move(o, step, from=o.active) {
    for (let i=from+step;i>=0 && i<o.items.length;i+=step) {
      if (!o.items[i].disabled) {mark(o,i);break}
    }
  }
  function selectInit(source) {
    const f = field(source,'select',filterLabels[source.dataset.f] || selectLabels[source.name] || (source.id === 'detCard' ? '选择卡' : source.id === 'displayCurrency' ? '显示币种' : '选择关联订阅'));
    const control = triggerFor(source,f,false);
    const text = control.firstElementChild;
    const sync = () => {
      const chosen = source.selectedOptions[0];
      text.textContent = chosen?.text || '请选择';
      text.toggleAttribute('data-empty',!chosen);
      control.title = chosen?.text || '';
    };
    const o = {anchor:control,control,kind:'list',minWidth:180,active:-1,
      draw() {list(o,Array.from(source.options,(op,i) => ({label:op.text,value:op.value,selected:i===source.selectedIndex,disabled:op.disabled || !!op.closest('optgroup')?.disabled})),f.label.id,false)},
      choose(i) {const item=o.items[i];if (item && !item.disabled) commit(source,item.value,control,sync)}
    };
    function show(last=false) {
      if (usable(o)) focus(control);
      open(o);
      if (current !== o) return;
      const s = source.selectedIndex;
      if (s >= 0 && !o.items[s]?.disabled) mark(o,s);
      else move(o,last ? -1 : 1,last ? o.items.length : -1);
    }
    control.addEventListener('click',() => current === o ? close(true) : show());
    control.addEventListener('keydown',e => {
      if (e.isComposing) return;
      const {key} = e;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        swallow(e);
        if (current !== o) show(key === 'ArrowUp');
        else move(o,key === 'ArrowDown' ? 1 : -1);
      } else if (current === o && (key === 'Home' || key === 'End')) {
        swallow(e);move(o,key === 'Home' ? 1 : -1,key === 'Home' ? -1 : o.items.length);
      } else if (key === 'Enter' || key === ' ') {
        swallow(e);
        if (current !== o) show();else if (o.active >= 0) o.choose(o.active);
      }
    });
    source.addEventListener('input',sync);
    source.addEventListener('change',sync);
    sync();
    return o;
  }
  function currencyInit(control) {
    const f = field(control,'currency','币种');
    const wrap = document.createElement('div');
    wrap.className = 'xp-combo';
    wrap.innerHTML = `${coins}<button type="button" class="xp-combo__toggle" tabindex="-1" aria-label="展开推荐币种" aria-expanded="false">${chevron}</button>`;
    const toggle = wrap.lastElementChild;
    const oldList = control.list;
    control.removeAttribute('list');
    oldList?.remove();
    control.id = f.id;
    control.classList.add('xp-combo__input');
    control.setAttribute('role','combobox');
    control.setAttribute('aria-autocomplete','list');
    control.setAttribute('aria-expanded','false');
    control.autocomplete = 'off';
    control.spellcheck = false;
    control.autocapitalize = 'characters';
    control.placeholder = 'CNY';
    control.before(wrap);
    toggle.before(control);
    let all = false, picking = false;
    const o = {anchor:wrap,control,toggle,kind:'list',minWidth:200,active:-1,
      draw() {
        const q = control.value.trim().toUpperCase();
        const items = currencyCodes.filter(([code]) => all || !q || code.startsWith(q)).map(([value,label]) => ({value,label,selected:value===q}));
        list(o,items,'',true);
        if (!items.length) {
          const status = document.createElement('p');
          status.className = 'xp-status';
          status.setAttribute('role','status');
          if (/^[A-Z]{3}$/.test(q)) {
            status.textContent = '将使用自定义代码 ';
            const code = document.createElement('b');code.textContent=q;status.append(code);
          } else status.textContent = '无推荐匹配，可直接输入三位字母代码';
          panel.append(status);
        }
      },
      choose(i) {
        const item = o.items[i];
        if (!item) return;
        picking = true;
        commit(control,item.value,control);
        picking = false;
      }
    };
    function show(showAll) {
      all = showAll;
      if (current === o) {o.draw();place()}
      else open(o);
      if (current === o) mark(o,-1);
    }
    control.addEventListener('input',e => {
      if (!picking && !e.isComposing && document.activeElement === control) show(false);
    });
    control.addEventListener('compositionend',() => {if (document.activeElement === control) show(false)});
    toggle.addEventListener('pointerdown',e => {if (e.pointerType === 'mouse') e.preventDefault()});
    toggle.addEventListener('click',() => {
      if (current === o) close(true);
      else {focus(control);show(true)}
    });
    control.addEventListener('keydown',e => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        swallow(e);
        if (current !== o) show(true);
        if (current === o) move(o,e.key === 'ArrowDown' ? 1 : -1,o.active < 0 && e.key === 'ArrowUp' ? o.items.length : o.active);
      } else if (e.key === 'Enter' && current === o) {
        swallow(e);
        if (o.active >= 0) o.choose(o.active);else close(true);
      }
    });
    return o;
  }
  /* Dates retain the original hidden input[type=date], and use the app's ISO range and Beijing day. */
  const weekdays = ['一','二','三','四','五','六','日'];
  const minDate = '1970-01-01', maxDate = '2200-12-31';
  const clamp = d => d < minDate ? minDate : d > maxDate ? maxDate : d;
  function dateInit(source) {
    const f = field(source,'date','日期');
    const control = triggerFor(source,f,true);
    const text = control.querySelector('.xp-trigger__text');
    let activeDate, mode = 'days', yearError = '', monthIndex = 0;
    const sync = () => {
      const value = validDate(source.value) ? source.value : '';
      text.textContent = value || source.dataset.empty || '选择日期';
      text.toggleAttribute('data-empty',!value);
    };
    const o = {anchor:control,control,kind:'date',minWidth:296,draw};
    function draw() {
      const selected = source.value, now = today();
      const {y,m,d} = P(activeDate), td = P(now), id = f.id;
      const nav = mode === 'days';
      panel.setAttribute('role','dialog');
      panel.setAttribute('aria-label',`${f.label.textContent.trim()}：选择日期`);
      let h = `<div class="xp-cal"><div class="xp-cal__head">
<button type="button" class="xp-iconbtn" data-xp-act="prev" aria-label="上个月"${!nav || (y===1970&&m===1) ? ' disabled' : ''}>${prev}</button>
<div class="xp-cal__title" id="${id}-cal-title">
<button type="button" class="xp-cal__jump" data-xp-act="year" aria-expanded="${mode==='year'}" aria-label="${y}年，选择年份">${y}年${chevron}</button>
<button type="button" class="xp-cal__jump" data-xp-act="month" aria-expanded="${mode==='month'}" aria-label="${m}月，选择月份">${m}月${chevron}</button></div>
<button type="button" class="xp-iconbtn" data-xp-act="next" aria-label="下个月"${!nav || (y===2200&&m===12) ? ' disabled' : ''}>${next}</button></div>`;
      if (nav) {
        const off = (new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7, n=dim(y,m);
        const empty = '<div role="gridcell" class="xp-cal__cell"></div>';
        const cells = Array(off).fill(empty);
        for (let nDay=1;nDay<=n;nDay++) {
          const day=F(y,m,nDay), s=day===selected, t=day===now;
          cells.push(`<div role="gridcell" class="xp-cal__cell" aria-selected="${s}"><button type="button" class="xp-day${t?' is-today':''}${s?' is-sel':''}" data-day="${nDay}" tabindex="${nDay===d ? 0 : -1}" aria-label="${y}年${m}月${nDay}日 星期${weekdays[(off+nDay-1)%7]}${t?'（今天）':''}"${t?' aria-current="date"':''}>${nDay}</button></div>`);
        }
        while(cells.length%7) cells.push(empty);
        let rows='';
        for(let i=0;i<cells.length;i+=7) rows+=`<div role="row" class="xp-cal__row">${cells.slice(i,i+7).join('')}</div>`;
        h += `<div class="xp-cal__grid" role="grid" aria-labelledby="${id}-cal-title"><div role="row" class="xp-cal__row">${weekdays.map(w=>`<div role="columnheader" class="xp-cal__wd" aria-label="星期${w}">${w}</div>`).join('')}</div>${rows}</div>`;
      } else if (mode === 'month') {
        h += `<div class="xp-cal__pane"><div class="xp-mon-grid" role="group" aria-label="${y}年 选择月份">${Array.from({length:12},(_,i)=>`<button type="button" class="xp-mon${y===td.y && i+1===td.m?' is-today':''}" data-month="${i+1}" aria-pressed="${i+1===m}" tabindex="${i===monthIndex?0:-1}">${i+1}月</button>`).join('')}</div></div>`;
      } else {
        h += `<div class="xp-cal__pane xp-yr"><label class="xp-yr__label" for="${id}-year">跳转到年份</label>
<div class="xp-yr__row"><input id="${id}-year" class="xp-yr__input" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${y}" aria-describedby="${id}-year-msg" aria-invalid="${!!yearError}">
<button type="button" class="xp-btn xp-btn--primary" data-xp-act="yapply">跳转</button></div>
<p id="${id}-year-msg" class="xp-yr__msg${yearError?' is-err':''}" aria-live="polite">${yearError || '可输入 1970–2200 之间的年份'}</p></div>`;
      }
      h += `<div class="xp-cal__foot"><span class="xp-cal__btns"><button type="button" class="xp-btn xp-btn--text" data-xp-act="today">今天</button>${source.hasAttribute('data-optional')&&source.value?'<button type="button" class="xp-btn xp-btn--text" data-xp-act="clear">清除</button>':''}</span><span class="xp-cal__hint">${nav?'方向键移动 · 回车选定':mode==='month'?'选择月份后返回日期':'Esc 返回日期'}</span></div></div>`;
      panel.innerHTML = h;
    }
    function redraw(where) {
      draw();place();
      const target = panel.querySelector(where) || panel.querySelector('.xp-day[tabindex="0"]');
      focus(target);
      scrollPanel(target);
      if (target?.classList.contains('xp-yr__input')) target.select();
    }
    const daySelector = '.xp-day[tabindex="0"]';
    function show() {
      activeDate = validDate(source.value) ? source.value : clamp(today());
      mode = 'days';yearError = '';
      open(o);
      if (current === o) {const day = panel.querySelector(daySelector);focus(day);scrollPanel(day)}
    }
    function choose(value) {if (validDate(value)) commit(source,value,control,sync)}
    function applyYear() {
      const value = panel.querySelector('.xp-yr__input').value.trim();
      if (!/^\d{4}$/.test(value) || +value<1970 || +value>2200) {
        yearError = '请输入 1970–2200 之间的四位年份';
        redraw('.xp-yr__input');return;
      }
      const {m,d} = P(activeDate);
      activeDate = F(+value,m,Math.min(d,dim(+value,m)));
      mode='days';yearError='';redraw(daySelector);
    }
    o.click = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const a = b.dataset.xpAct, {y,m,d}=P(activeDate);
      if (b.dataset.day) choose(F(y,m,+b.dataset.day));
      else if (b.dataset.month) {
        const mm = +b.dataset.month;activeDate=F(y,mm,Math.min(d,dim(y,mm)));mode='days';redraw(daySelector);
      } else if (a==='prev' || a==='next') {
        activeDate=clamp(addMonths(activeDate,a==='prev'?-1:1));redraw(`[data-xp-act="${a}"]:not(:disabled)`);
      } else if (a==='month') {
        mode=mode==='month'?'days':'month';monthIndex=m-1;redraw(mode==='month'?'.xp-mon[tabindex="0"]':daySelector);
      } else if (a==='year') {
        mode=mode==='year'?'days':'year';yearError='';redraw(mode==='year'?'.xp-yr__input':daySelector);
      } else if (a==='yapply') applyYear();
      else if (a==='today') choose(clamp(today()));
      else if (a==='clear') commit(source,'',control,sync);
    };
    o.key = e => {
      if (e.key==='Escape' && mode!=='days') {
        swallow(e);const a=mode;mode='days';redraw(`[data-xp-act="${a}"]`);return;
      }
      if (e.target.matches('.xp-yr__input') && e.key==='Enter') {swallow(e);applyYear();return}
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
      if (e.target.matches('.xp-day')) {
        if (Object.hasOwn(step,e.key)) {swallow(e);activeDate=clamp(addDays(activeDate,step[e.key]));redraw(daySelector)}
        else if (e.key==='PageUp' || e.key==='PageDown') {
          swallow(e);activeDate=clamp(addMonths(activeDate,(e.key==='PageUp'?-1:1)*(e.shiftKey?12:1)));redraw(daySelector);
        }
      } else if (e.target.matches('.xp-mon') && Object.hasOwn(step,e.key)) {
        swallow(e);
        monthIndex=Math.min(11,Math.max(0,+e.target.dataset.month-1+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-4,ArrowDown:4}[e.key])));
        redraw('.xp-mon[tabindex="0"]');
      }
    };
    control.addEventListener('click',() => current===o ? close(true) : show());
    control.addEventListener('keydown',e => {
      if (!e.isComposing && ['ArrowDown','ArrowUp','Enter',' '].includes(e.key) && current!==o) {swallow(e);show()}
    });
    source.addEventListener('input',sync);
    source.addEventListener('change',sync);
    sync();
    return o;
  }
  function enhance(el) {
    if (seen.has(el)) return seen.get(el);
    let o;
    if (el.matches(SELECT)) o=selectInit(el);
    else if (el.matches(CURRENCY)) o=currencyInit(el);
    else if (el.matches(DATE)) o=dateInit(el);
    else if (el.matches(FILE)) {
      const wrap=document.createElement('div');wrap.className='xp-file';
      wrap.innerHTML=svg('M8 10.5V3M5 5.5l3-3 3 3M3 10.5v2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2');
      el.before(wrap);wrap.append(el);
    }
    seen.set(el,o);return o;
  }
  const tabbable = scope => Array.from(scope.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')).filter(el=>
    !panel.contains(el) && !el.disabled && el.tabIndex>=0 && visible(el));
  function dateTab(o,e) {
    const stops = Array.from(panel.querySelectorAll('button,input')).filter(el=>!el.disabled && el.tabIndex>=0 && visible(el));
    const i = stops.indexOf(document.activeElement), step=e.shiftKey?-1:1;
    const within = stops[i+step];
    swallow(e);
    if (within) {focus(within);scrollPanel(within);return}
    const scope = box.contains(o.anchor) ? box : document;
    const ordered = tabbable(scope), j=ordered.indexOf(o.control);
    close();
    focus(ordered[j+step] || (e.shiftKey ? ordered.at(-1) : ordered[0]) || o.control);
  }
  document.addEventListener('keydown',e=>{
    const o = current;
    if (!o) return;
    if (e.key==='Escape') {
      if (!panel.isConnected || !usable(o)) {close();return}
      if (o.kind==='date') o.key(e);
      if (!e.defaultPrevented) {swallow(e);close(true)}
      return;
    }
    if (e.isComposing || (!o.anchor.contains(e.target) && !panel.contains(e.target))) return;
    if (o.kind==='date' && panel.contains(e.target)) {
      if (e.key==='Tab') {dateTab(o,e);return}
      o.key(e);
    } else if (e.key==='Tab') close();
  },true);
  panel.addEventListener('pointerdown',e=>{
    if (current?.kind==='list' && e.pointerType==='mouse' && e.target.closest('.xp-opt')) e.preventDefault();
  });
  panel.addEventListener('pointermove',e=>{
    if (current?.kind!=='list' || e.pointerType==='touch') return;
    const row=e.target.closest('.xp-opt');
    if (row && !current.items[+row.dataset.i]?.disabled && current.active!==+row.dataset.i) mark(current,+row.dataset.i,false);
  });
  panel.addEventListener('click',e=>{
    const o=current;
    if (o?.kind==='date') o.click(e);
    else if (o) {const row=e.target.closest('.xp-opt');if (row) o.choose(+row.dataset.i)}
  });
  function outside(e) {
    if (current && !current.anchor.contains(e.target) && !panel.contains(e.target)) close();
  }
  document.addEventListener('pointerdown',outside,true);
  document.addEventListener('focusin',outside,true);
  window.addEventListener('resize',schedulePlace);
  window.addEventListener('scroll',e => {if(!panel.contains(e.target))schedulePlace()},true);
  window.visualViewport?.addEventListener('resize',schedulePlace);
  window.visualViewport?.addEventListener('scroll',schedulePlace);
  box.addEventListener('animationend',schedulePlace);
  /* Observe only authored render roots; ignore mutations inside the custom panel, and never observe layout/style. */
  const lifecycle = new MutationObserver(records => {
    if (current && (!panel.isConnected || !usable(current))) close();
    for (const record of records) {
      if (record.type!=='childList' || panel.contains(record.target) || record.target===panel) continue;
      for (const n of record.addedNodes) {
        if (n.nodeType!==1 || n===panel || panel.contains(n)) continue;
        if (n.matches(sources)) enhance(n);
        for (const el of n.querySelectorAll(sources)) enhance(el);
      }
    }
  });
  lifecycle.observe(viewRoot,{childList:true,subtree:true});
  lifecycle.observe(box,{childList:true,subtree:true});
  lifecycle.observe(modalLayer,{attributes:true,attributeFilter:['class']});
  lifecycle.observe(confirmLayer,{attributes:true,attributeFilter:['class']});
  document.querySelectorAll(sources).forEach(enhance);
})();

void checkSession();
})();
