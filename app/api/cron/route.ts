import { NextResponse } from "next/server";
import { sendTomorrowDressGuide } from "@/lib/sendTomorrowDressGuide";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");

  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json(
      {
        message: "Unauthorized",
      },
      {
        status: 401,
      },
    );
  }

  try {
    const data = await sendTomorrowDressGuide();

    return NextResponse.json({
      message: "success",
      data,
    });
  } catch (error) {
    console.error("发送明日五行穿衣指南失败：", error);

    return NextResponse.json(
      {
        message: "failed",
        error: error instanceof Error ? error.message : String(error),
      },
      {
        status: 500,
      },
    );
  }
}