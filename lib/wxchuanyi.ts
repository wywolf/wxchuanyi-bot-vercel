import axios from "axios";
import * as cheerio from "cheerio";

const BASE_URL = "https://cs.hanyunshi.com/wxchuanyi";

const WECOM_WEBHOOK_URL = process.env.WECOM_WEBHOOK_URL;

if (!WECOM_WEBHOOK_URL) {
  throw new Error("缺少 WECOM_WEBHOOK_URL，请检查环境变量");
}

interface DressGuide {
  date: string;
  ganzhi: string;
  luckyColors: string[];
  secondLuckyColors: string[];
  normalColors: string[];
  cautionColors: string[];
  avoidColors: string[];
  luckyElement: string;
  luckyNumbers: string;
  pageUrl: string;
}

function cleanText(text: string) {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vercel 服务器可能不在中国时区。
 * 这里使用 Asia/Shanghai 计算“北京时间的明天”。
 */
function getShanghaiTomorrowDate() {
  const now = new Date();

  const shanghaiNow = new Date(
    now.toLocaleString("en-US", {
      timeZone: "Asia/Shanghai",
    }),
  );

  shanghaiNow.setDate(shanghaiNow.getDate() + 1);

  return shanghaiNow;
}

function buildDressGuideUrl(date: Date) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  return `${BASE_URL}/${year}-${month}-${day}/`;
}

function extractTodayColorGroups(text: string) {
  const colorWords = [
    "黑色",
    "蓝色",

    "白色",
    "金黄",
    "银色",
    "灰色",
    "米白",

    "红色",
    "紫色",
    "粉色",
    "橙红",

    "黄色",
    "咖色",
    "棕色",
    "米黄",
    "驼色",

    "绿色",
    "青色",
    "苍青",
    "翠绿",
  ];

  const startMatch = text.match(/今日五行穿衣\s*大吉色/);
  const endMatch = text.match(/今日大吉颜色解读/);

  if (!startMatch || typeof startMatch.index !== "number") {
    return {
      luckyColors: [],
      secondLuckyColors: [],
      normalColors: [],
      cautionColors: [],
      avoidColors: [],
    };
  }

  const startIndex = startMatch.index;

  const endIndex =
    endMatch && typeof endMatch.index === "number"
      ? endMatch.index
      : text.length;

  const todayBlock = text.slice(startIndex, endIndex);

  const foundColors = colorWords
    .map((color) => ({
      color,
      index: todayBlock.indexOf(color),
    }))
    .filter((item) => item.index !== -1)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.color);

  return {
    luckyColors: foundColors.slice(0, 2),
    secondLuckyColors: foundColors.slice(2, 7),
    normalColors: foundColors.slice(7, 11),
    cautionColors: foundColors.slice(11, 16),
    avoidColors: foundColors.slice(16, 20),
  };
}

async function fetchDressGuide(date: Date): Promise<DressGuide> {
  const pageUrl = buildDressGuideUrl(date);

  const res = await axios.get(pageUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36",
    },
    timeout: 10000,
  });

  const $ = cheerio.load(res.data);
  const bodyText = cleanText($("body").text());

  const dateMatch = bodyText.match(
    /(\d{4}年\d{2}月\d{2}日\s+\S+\s+星期[一二三四五六日])/,
  );

  const ganzhiMatch = bodyText.match(
    /(甲|乙|丙|丁|戊|己|庚|辛|壬|癸).{0,8}年\s+(甲|乙|丙|丁|戊|己|庚|辛|壬|癸).{0,8}月\s+(甲|乙|丙|丁|戊|己|庚|辛|壬|癸).{0,8}日\s+冲./,
  );

  const luckyElementMatch = bodyText.match(/大吉五行\s*([金木水火土])/);
  const luckyNumbersMatch = bodyText.match(/大吉数字\s*([0-9、]+)/);

  const colorGroups = extractTodayColorGroups(bodyText);

  return {
    date: dateMatch?.[1] || "明日",
    ganzhi: ganzhiMatch?.[0] || "",
    luckyColors: colorGroups.luckyColors,
    secondLuckyColors: colorGroups.secondLuckyColors,
    normalColors: colorGroups.normalColors,
    cautionColors: colorGroups.cautionColors,
    avoidColors: colorGroups.avoidColors,
    luckyElement: luckyElementMatch?.[1] || "",
    luckyNumbers: luckyNumbersMatch?.[1] || "",
    pageUrl,
  };
}

function buildMarkdownMessage(guide: DressGuide) {
  return `
# 明日五行穿衣指南

> ${guide.date}

${guide.ganzhi ? `**明日干支**：${guide.ganzhi}` : ""}

**大吉色**
${guide.luckyColors.map((item) => `- ${item}`).join("\n")}

**次吉色**
${guide.secondLuckyColors.map((item) => `- ${item}`).join("\n")}

**平平色**
${guide.normalColors.map((item) => `- ${item}`).join("\n")}

**慎用色**
${guide.cautionColors.map((item) => `- ${item}`).join("\n")}

**忌用色**
${guide.avoidColors.map((item) => `- ${item}`).join("\n")}

${guide.luckyElement ? `**大吉五行**：${guide.luckyElement}` : ""}
${guide.luckyNumbers ? `**大吉数字**：${guide.luckyNumbers}` : ""}

[查看完整指南](${guide.pageUrl})
`;
}

async function sendWeComMarkdown(content: string) {
  const res = await axios.post(WECOM_WEBHOOK_URL!, {
    msgtype: "markdown",
    markdown: {
      content,
    },
  });

  return res.data;
}

export async function sendTomorrowDressGuide() {
  const tomorrow = getShanghaiTomorrowDate();
  const guide = await fetchDressGuide(tomorrow);
  const message = buildMarkdownMessage(guide);
  const result = await sendWeComMarkdown(message);

  return {
    result,
    guide,
  };
}