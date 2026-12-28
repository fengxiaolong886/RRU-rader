const official = (company,name,url,hosts,path,type = 'rss') => ({id:company,company,name,url,hosts,path,type});

export const sourceList = [
  official('ericsson','爱立信官方公告','https://news.cision.com/ericsson/ListItems?format=rss',['news.cision.com'],/^\/ericsson\/r\/[^/]+,c\d+$/u),
  { ...official('nokia','诺基亚官方公告','https://rss.globenewswire.com/en/search/organization/Nokia%20Oyj',['rss.globenewswire.com'],/^\/news-release\/\d{4}\/\d{2}\/\d{2}\/\d+\/0\/en\/[^/]+\.html$/u,'linked'), publisher: 'Nokia Oyj' },
  official('huawei','华为中文新闻 RSS','https://www.huawei.com/cn/rss-feeds/huawei-updates/rss',['www.huawei.com','huawei.com'],/^\/(?:cn|en)\/news\//u),
  official('zte','中兴通讯全球新闻','https://www.zte.com.cn/bin/newslist?parentPath=%2Fcontent%2Fzte-site%2Fwww-zte-com-cn%2Fglobal%2Fabout%2Fnews&resourceType=zte-site%2Fcomponents%2Fstructure%2Fnews-detail-page&orderBy=createDate&sortOrder=desc&limit=24&offset=0',['www.zte.com.cn','zte.com.cn'],/^\/global\/about\/news\/.+\.html$/u,'zte'),
  official('samsung','三星 Networks 新闻 RSS','https://news.samsung.com/global/category/products/network-solutions/feed',['news.samsung.com'],/^\/global\/[a-z\d][^/]+\/?$/u),
  official('1finity','1Finity 新闻公告','https://www.1finity.com/sitemap.xml',['www.1finity.com','1finity.com'],/^\/newsroom\/(?:announcement|press-release)\/.+/u,'sitemap'),
  official('mavenir','Mavenir 新闻稿','https://www.mavenir.com/newsroom/press-releases/',['www.mavenir.com','mavenir.com'],/^\/press-releases\/.+/u,'linked'),
];
