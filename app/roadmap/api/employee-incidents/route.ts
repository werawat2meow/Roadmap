import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const employeeCodes = Array.isArray(body?.employeeCodes)
      ? body.employeeCodes.filter((code: unknown) => String(code ?? "").trim())
      : [];

    if (employeeCodes.length === 0) {
      return NextResponse.json(
        { success: false, error: "ไม่พบรหัสพนักงานสำหรับค้นหาบทลงโทษ" },
        { status: 400 },
      );
    }

    const apiUrl = process.env.INCIDENT_API_URL;
    const apiKey = process.env.INCIDENT_API_KEY;

    if (!apiUrl || !apiKey) {
      return NextResponse.json(
        { success: false, error: "ยังไม่ได้ตั้งค่า Incident API" },
        { status: 500 },
      );
    }

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        employee_codes: employeeCodes,
        start_date: body.startDate,
        end_date: body.endDate,
      }),
      cache: "no-store",
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { success: false, error: "เรียกข้อมูลบทลงโทษจากระบบภายนอกไม่สำเร็จ" },
        { status: response.status },
      );
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Employee incidents API error", error);
    return NextResponse.json(
      { success: false, error: "ไม่สามารถเชื่อมต่อระบบบทลงโทษได้" },
      { status: 500 },
    );
  }
}
