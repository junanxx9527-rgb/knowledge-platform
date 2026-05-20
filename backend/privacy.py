"""他人可见的敏感字段脱敏工具。"""


def mask_email(email: str) -> str:
    """junanxx9527@gmail.com → j*********7@gmail.com
    保留 local 首尾各 1 个字符，中间全部替换为 *；
    local 长度 ≤ 2 时仅保留首字符 + 1 个 *。"""
    at = email.find("@")
    if at < 1:
        return email
    local, domain = email[:at], email[at:]
    if len(local) <= 2:
        return local[0] + "*" + domain
    return local[0] + "*" * (len(local) - 2) + local[-1] + domain
