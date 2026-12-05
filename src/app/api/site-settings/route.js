import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/participantsDb';
import { getSiteSettings, updateSiteSettings } from '@/lib/siteSettingsDb';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const settings = await getSiteSettings();
    return NextResponse.json(settings, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (err) {
    console.error('Site Settings GET Error:', err);
    return NextResponse.json({
      show_member_page: true,
      show_top_spender_page: true,
    });
  }
}

export async function POST(request) {
  try {
    if (!(await verifyAdminSession())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const updated = await updateSiteSettings(body || {});
    return NextResponse.json({ success: true, settings: updated });
  } catch (err) {
    console.error('Site Settings POST Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
