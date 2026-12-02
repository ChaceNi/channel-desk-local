#!/usr/bin/env python3
"""Set a shared dashboard password in the external runtime config, never in Git."""
import argparse
import getpass
import hashlib
import json
import os
import pathlib
import re
import secrets
import tempfile


def validate_record(value):
    if not isinstance(value, dict) or value.get('version') != 1 or value.get('sharingEnabled') is not True:
        raise ValueError('请先运行 python3 deploy/server/password.py 设置访问密码。')
    for key, size in [('salt', 64), ('hash', 128), ('revision', 32)]:
        if not isinstance(value.get(key), str) or not re.fullmatch('[a-f0-9]{' + str(size) + '}', value[key]):
            raise ValueError('访问密码配置无效，请重新设置。')
    return value


def password_record(password):
    if not isinstance(password, str) or not 6 <= len(password.encode('utf-16-le')) // 2 <= 128 or '\n' in password or '\r' in password:
        raise ValueError('密码需为 6–128 位，不能包含换行。')
    salt = secrets.token_hex(32)
    # Matches Node crypto.scrypt defaults and the local dashboard's access.json.
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=16384, r=8, p=1,
                            dklen=64, maxmem=64 * 1024 * 1024).hex()
    return dict(version=1, salt=salt, hash=digest, revision=secrets.token_hex(16), sharingEnabled=True)


def prompt_record():
    import sys
    import warnings
    if not sys.stdin.isatty():
        raise ValueError('请在交互式 SSH 终端运行，密码不会回显。')
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        first = getpass.getpass('共享访问密码（6–128 位，隐藏输入）：')
        second = getpass.getpass('再次输入共享访问密码：')
    if first != second:
        raise ValueError('两次密码不一致，未修改配置。')
    return password_record(first)


def main():
    parser = argparse.ArgumentParser(description='设置服务器看板共享访问密码，不显示密码或应用凭据')
    parser.add_argument('--config', default=str(pathlib.Path.home() / '.config/channel-desk/runtime.config.json'))
    args = parser.parse_args()
    file = pathlib.Path(args.config).absolute()
    if os.getuid() == 0:
        raise ValueError('请使用 deploy 等普通部署账号，不要加 sudo。')
    if file.is_symlink() or file.parent.is_symlink() or not file.is_file():
        raise ValueError('请提供已有的、非符号链接的服务器运行配置文件。')
    info = file.stat()
    if info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError('配置须由当前部署账号持有，权限为 600 或 400。')
    config = json.loads(file.read_text())
    if not isinstance(config, dict) or any(not isinstance(config.get(key), str) or not config[key]
        for key in ['CHANNEL_DESK_PUBLIC_ORIGIN', 'SHOPIFY_CLIENT_ID', 'SHOPIFY_CLIENT_SECRET']):
        raise ValueError('现有运行配置缺少必需字段，未修改。')
    config['CHANNEL_DESK_PASSWORD_ACCESS'] = prompt_record()
    descriptor, name = tempfile.mkstemp(prefix='.password-', dir=file.parent)
    try:
        with os.fdopen(descriptor, 'w') as stream:
            json.dump(config, stream, indent=2)
            stream.write('\n')
        os.replace(name, file)
    finally:
        if os.path.exists(name):
            os.unlink(name)
    print('密码哈希已保存；Shopify 凭据与网站地址已保留。请部署或重建应用容器以加载新配置。')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        import sys
        print('设置未完成：请检查部署账号、配置路径和权限，以及两次密码是否一致；未输出任何凭据。', file=sys.stderr)
        sys.exit(1)
