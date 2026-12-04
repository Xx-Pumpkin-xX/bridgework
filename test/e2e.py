# End-to-end demo walk in a real browser (needs: pip install playwright && playwright install chromium).
# Usage: python3 test/e2e.py http://localhost:3000/   — start the server with DEMO_MODE=1 on a fresh DB first.
# Screenshots go to ./shots/
import sys, re
from playwright.sync_api import sync_playwright, expect
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:4100/'
import os; os.makedirs('shots', exist_ok=True)
import os; os.makedirs('shots', exist_ok=True)
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(BASE); pg.wait_for_selector('.hero')
    pg.screenshot(path='shots/01-home.png', full_page=True)
    pg.goto(BASE + '#/tasks'); pg.wait_for_selector('.ticket'); pg.screenshot(path='shots/02-tasks.png', full_page=True)
    pg.goto(BASE + '#/tasks/BW-T001'); pg.wait_for_selector('text=Vai trò'); pg.screenshot(path='shots/03-task.png', full_page=True)
    # as PL
    pg.click('.demo-bar >> text=Project Lead'); pg.wait_for_selector('text=Việc cần xử lý')
    pg.screenshot(path='shots/04-dash.png', full_page=True)
    pg.goto(BASE + '#/admin/tasks/BW-T001?tab=team'); pg.wait_for_selector('.teamcheck')
    txt = pg.inner_text('.teamcheck'); assert 'Thiếu vai Market Researcher' in txt, txt
    pg.screenshot(path='shots/05-team-gap.png', full_page=True)
    pg.click('text=Tìm người cho Market Researcher'); pg.wait_for_selector('.cand')
    body = pg.inner_text('main')
    for want in ['Khớp lịch', 'Cần xác nhận giờ', 'Vướng buổi check-in', 'Trùng buổi check-in', 'Thiếu giờ']:
        assert want in body, want
    pg.screenshot(path='shots/06-match.png', full_page=True)
    pg.locator('.cand', has_text='Trần Minh Anh').locator('button[data-act=invite]').click()
    pg.wait_for_selector('.cand >> text=Đã mời')
    # as student research
    pg.click('.demo-bar >> text=Sinh viên — Research'); pg.wait_for_selector('text=Lời mời từ PL')
    pg.screenshot(path='shots/07-student.png', full_page=True)
    pg.click('text=Xem & ứng tuyển'); pg.wait_for_selector('form[data-form=apply]')
    # submit empty mini-task first: expect validation errors
    pg.click('form[data-form=apply] button[type=submit]'); pg.wait_for_selector('.err')
    pg.fill('textarea[name=mini_task_answer]', 'Bộ 5 câu hỏi: tần suất, lý do chọn quán, quán đang đi, điều làm bỏ quán, kênh biết quán. Kiểm tra bằng câu bẫy và loại phản hồi quá nhanh.')
    for n in ['confirm_schedule', 'confirm_hours', 'confirm_checkin', 'confirm_compensation']:
        pg.check(f'input[name={n}]')
    pg.screenshot(path='shots/08-apply.png', full_page=True)
    pg.click('form[data-form=apply] button[type=submit]'); pg.wait_for_selector('text=Đã nhận đơn ứng tuyển')
    # PL review
    pg.click('.demo-bar >> text=Project Lead'); pg.wait_for_selector('text=Việc cần xử lý')
    pg.goto(BASE + '#/admin/tasks/BW-T001?tab=apps'); pg.wait_for_selector('form[data-form=review]')
    form = pg.locator('article', has_text='Trần Minh Anh').locator('form[data-form=review]')
    form.locator('input[name=c_output]').check(); form.locator('input[name=c_start]').check(); form.locator('input[name=c_quality]').check()
    form.locator('input[name=result][value=phu-hop]').check()
    form.locator('textarea[name=reason]').fill('Câu hỏi bám persona, có cách kiểm tra chất lượng dữ liệu.')
    form.locator('button[type=submit]').click()
    pg.locator('article', has_text='Trần Minh Anh').locator('text=Thêm vào đội — chính').click()
    pg.wait_for_selector('.teamcheck.ok')
    pg.click('text=Gửi xác nhận cho thành viên & SME'); pg.wait_for_selector('text=Mở lại để điều chỉnh')
    pg.screenshot(path='shots/09-team-wait.png', full_page=True)
    for who in ['Sinh viên — Research', 'Sinh viên — Content']:
        pg.click(f'.demo-bar >> text={who}'); pg.wait_for_selector('text=Đội cần bạn xác nhận')
        pg.click('text=Tôi xác nhận tham gia'); pg.wait_for_timeout(400)
    pg.click('.demo-bar >> text=SME (F&B)'); pg.wait_for_selector('text=Đồng ý đội này')
    pg.screenshot(path='shots/10-sme.png', full_page=True)
    pg.click('text=Đồng ý đội này'); pg.wait_for_timeout(500)
    pg.click('.demo-bar >> text=Project Lead'); pg.wait_for_selector('text=Việc cần xử lý')
    pg.goto(BASE + '#/admin/tasks/BW-T001?tab=team'); pg.wait_for_selector('.teamcheck')
    assert 'đã chốt' in pg.inner_text('.teamcheck').lower(), pg.inner_text('.teamcheck')
    pg.screenshot(path='shots/11-locked.png', full_page=True)
    # mobile
    m = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page()
    m.on('pageerror', lambda e: errors.append(str(e)))
    m.goto(BASE); m.wait_for_selector('.hero'); m.screenshot(path='shots/m1-home.png', full_page=True)
    m.goto(BASE + '#/waitlist'); m.wait_for_selector('form'); m.screenshot(path='shots/m2-waitlist.png', full_page=True)
    m.fill('input[name=full_name]', 'Test Mobile'); m.fill('input[name=email]', 'mobile@example.com'); m.fill('input[name=school]', 'ĐH Test')
    m.check('input[name=areas][value=data]'); m.fill('input[name=hours_per_week]', '8')
    m.click('button[type=submit]'); m.wait_for_selector('text=Bạn đã vào danh sách chờ')
    m.goto(BASE + '#/sme'); m.wait_for_selector('form'); m.screenshot(path='shots/m3-sme.png', full_page=True)
    b.close()
errors = [e for e in errors if not ('400' in e or '404' in e)]  # expected: the validation check + the /api/meta probe in preview
print('E2E OK' if not errors else 'CONSOLE ERRORS: ' + '\n'.join(errors)); sys.exit(1 if errors else 0)
