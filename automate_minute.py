import subprocess
import time
import sys

credentials = [
    {'equipo_tier2_id': '0e2316d2-3c03-48b4-aaad-c4cc33d5525d', 'email': 'serviciosprofesionalesv.a.ca@gmail.com', 'password': 'ByPuday87'},
    {'equipo_tier2_id': '1651434b-a856-4f4e-818c-3edfd46035b9', 'email': 'maitelch4@gmail.com', 'password': 'ByPabel96'},
    {'equipo_tier2_id': '1f66e32f-f635-4ce5-a47c-781a59eb9e10', 'email': 'dmdl597@gmail.com', 'password': 'ByPSn3$6KqP@ioaWG'},
    {'equipo_tier2_id': '283242c4-ad4d-4f75-acc5-99dee5f9b8eb', 'email': 'alvareztayron99@gmail.com', 'password': 'ByPatah84'},
    {'equipo_tier2_id': '3c6e3d9c-b738-44a0-9a66-94db21d75add', 'email': 'yoscarymata09@gmail.com', 'password': 'ByPenis32'},
    {'equipo_tier2_id': '51fd6fe6-45ee-40d0-85f6-1d860e068c25', 'email': 'quemollejachico@gmail.com', 'password': 'ByPRy2$e!X6wACpG!'},
    {'equipo_tier2_id': '53221bed-fb7e-413e-8256-8ffdbe9edd1f', 'email': 'lonthemaryplaza@proton.me', 'password': 'ByPihen24'},
    {'equipo_tier2_id': '5fb91ad4-d757-4a01-91ea-2bef732b68b3', 'email': 'dennychgriman002@gmail.com', 'password': 'ByPupuf47'},
    {'equipo_tier2_id': '6095ba0d-9f67-49ea-ac85-1b23e03d353b', 'email': 'richardandrade.voz@gmail.com', 'password': 'ByPebof87'},
    {'equipo_tier2_id': '7135a961-e9f6-441d-a0d2-9f47246edb92', 'email': 'montillayannelys83@gmail.com', 'password': 'ByPazun78'},
    {'equipo_tier2_id': '7f9bd2d4-d4ec-4f07-b9cd-acff8677ca66', 'email': 'brandy.yuleixy14@gmail.com', 'password': 'ByPKz8!gJRqc6H*3K'},
    {'equipo_tier2_id': '87b5ccb5-ff91-4697-a5fb-bf8dea63f367', 'email': 'coordinacionprimariacarg2@gmail.com', 'password': 'ByPezaf34'},
    {'equipo_tier2_id': '882c6bed-5589-45b4-9c16-ba3fbdc39c9d', 'email': 'pgandresaristi24@gmail.com', 'password': 'ByPorob84'},
    {'equipo_tier2_id': 'afae7a95-3dba-45e4-b056-0b81203f7763', 'email': 'francisleor@gmail.com', 'password': 'ByPXu3*jebU7smZ$Q'},
    {'equipo_tier2_id': 'b5e9f5be-cc10-4158-92df-f9c72631d3fb', 'email': 'trabajolilianavanessa@gmail.com', 'password': 'ByPopej77'},
    {'equipo_tier2_id': 'c148c9c5-c30b-454d-9204-98a4e5d681d9', 'email': 'yroscamata9@gmail.com', 'password': 'ByPigow28'},
    {'equipo_tier2_id': 'c6f4ddea-de3a-48a7-8537-72da4551cf16', 'email': 'jjruizperezd05@gmail.com', 'password': 'ByPiwah37'},
    {'equipo_tier2_id': 'f0588905-e67f-48d3-af01-3201dac389e0', 'email': 'davidhidalgo0911@gmail.com', 'password': 'ByPomox42'},
    {'equipo_tier2_id': 'f7b7e799-7eb1-47fe-b29e-85917e3dbcc6', 'email': 'jeanlapto11@gmail.com', 'password': 'ByPuton23'},
    {'equipo_tier2_id': 'f91b8ac5-1412-412a-b491-62f4e0fd1f54', 'email': 'anastasiadelarosa2711@gmail.com', 'password': 'ByPNs7@QV@Cz!q2J9'},
]

def adb_command(cmd):
    try:
        result = subprocess.run(['adb'] + cmd, capture_output=True, text=True, timeout=30)
        return result.stdout + result.stderr
    except Exception as e:
        return str(e)

def wait(s=2):
    time.sleep(s)

def click_center():
    adb_command(['shell', 'input', 'tap', '540', '960'])

def swipe_up():
    adb_command(['shell', 'swipe', '540', '1500', '540', '500', '1000'])

def swipe_down():
    adb_command(['shell', 'swipe', '540', '500', '540', '1500', '1000'])

def go_to_minute_app():
    adb_command(['shell', 'am', 'force-stop', 'com.bakerdata.minute'])
    time.sleep(1)
    adb_command(['shell', 'am', 'start', '-n', 'com.bakerdata.minute/.MainActivity'])
    time.sleep(2)

def login_with_credentials(email, password):
    click_center()
    wait(1)
    adb_command(['shell', 'input', 'text', email])
    wait(0.5)
    click_center()
    wait(1)
    adb_command(['shell', 'input', 'text', password])
    wait(0.5)
    click_center()
    wait(2)

def navigate_to_organization():
    click_center()
    wait(1)
    adb_command(['shell', 'input', 'tap', '360', '960'])
    wait(1)
    adb_command(['shell', 'input', 'tap', '540', '600'])
    wait(1)
    swipe_up()
    wait(0.5)
    swipe_down()
    wait(0.5)
    adb_command(['shell', 'input', 'tap', '200', '600'])
    wait(1)
    adb_command(['shell', 'input', 'tap', '540', '700'])
    wait(1)
    adb_command(['shell', 'input', 'tap', '700', '900'])
    wait(1)
    adb_command(['shell', 'input', 'tap', '540', '800'])
    wait(1)
    adb_command(['shell', 'input', 'text', '4NQ58WDW'])
    wait(0.5)
    adb_command(['shell', 'input', 'tap', '540', '900'])
    wait(2)

def logout():
    click_center()
    wait(1)
    adb_command(['shell', 'input', 'tap', '700', '960'])
    wait(1)
    adb_command(['shell', 'input', 'tap', '540', '800'])
    wait(1)

def process_account(cred):
    print(f'\nProcessing account: {cred["email"]}')
    try:
        go_to_minute_app()
        wait(2)
        login_with_credentials(cred['email'], cred['password'])
        navigate_to_organization()
        logout()
        print(f'  --- Completed: {cred["email"]}')
    except Exception as e:
        print(f'  --- ERROR with {cred["email"]}: {e}')
    wait(3)

if __name__ == '__main__':
    print(f'Starting automation for {len(credentials)} accounts...')
    print('=' * 60)
    for i, cred in enumerate(credentials, 1):
        print(f'\n[{i}/{len(credentials)}] Starting...')
        process_account(cred)
    print('\n' + '=' * 60)
    print('Automation completed for all accounts!')