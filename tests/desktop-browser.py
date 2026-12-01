"""Install the packaged Firefox or Edge extension and use its actual editor tab."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait

target = sys.argv[1]
archive = Path("artifacts", target, f"margin-{target}.zip").resolve()
with tempfile.TemporaryDirectory() as temporary:
    directory = Path(temporary)
    downloads = directory / "downloads"
    downloads.mkdir()
    with zipfile.ZipFile(archive) as bundle:
        bundle.extractall(directory / "extension")
    manifest = json.loads((directory / "extension/manifest.json").read_text())
    if target == "firefox":
        identifier = manifest["browser_specific_settings"]["gecko"]["id"]
        uuid = "f20d30ab-04c6-4aeb-8e55-6dd03b334339"
        options = webdriver.FirefoxOptions()
        options.add_argument("-headless")
        options.set_preference("extensions.webextensions.uuids", json.dumps({identifier: uuid}))
        options.set_preference("browser.download.folderList", 2)
        options.set_preference("browser.download.dir", str(downloads))
        options.set_preference("browser.download.useDownloadDir", True)
        options.set_preference("browser.helperApps.neverAsk.saveToDisk", "application/pdf")
        options.set_preference("pdfjs.disabled", True)
        driver = webdriver.Firefox(options=options)
    elif target == "edge":
        options = webdriver.EdgeOptions()
        options.add_argument("--headless=new")
        options.add_argument("--remote-debugging-pipe")
        options.add_argument("--enable-unsafe-extension-debugging")
        options.add_experimental_option("prefs", {"download.default_directory": str(downloads)})
        driver = webdriver.Edge(options=options)
    else:
        raise ValueError(f"Unknown browser: {target}")

    with driver:
        print(driver.capabilities["browserName"], driver.capabilities["browserVersion"], flush=True)
        if target == "firefox":
            assert driver.install_addon(str(archive), temporary=True) == identifier
            url = f"moz-extension://{uuid}/index.html"
        else:
            extension = driver.execute_cdp_cmd("Extensions.loadUnpacked", {"path": str(directory / "extension")})
            url = f"chrome-extension://{extension['id']}/index.html"
        driver.set_window_size(1400, 1000)
        driver.get(url)
        wait = WebDriverWait(driver, 60)
        try:
            paper = wait.until(lambda d: d.find_element(By.CSS_SELECTOR, '.paper.current[data-ready="true"]'))
            assert driver.execute_script("return (globalThis.browser ?? chrome).runtime.getManifest().name") == manifest["name"]
            driver.find_element(By.CSS_SELECTOR, '[data-tool="note"]').click()
            paper.click()
            message = f"Review saved in {target}"
            driver.find_element(By.ID, "note-text").send_keys(message)
            driver.find_element(By.ID, "note-save").click()
            wait.until(lambda d: message in d.find_element(By.ID, "cards").text and "Saved locally" in d.find_element(By.ID, "save-state").text)
            driver.refresh()
            wait.until(lambda d: message in d.find_element(By.ID, "cards").text)
            driver.find_element(By.ID, "export").click()
            exported = downloads / "Reading the Alps-annotated.pdf"
            wait.until(lambda d: exported.is_file() and exported.read_bytes().rstrip().endswith(b"%%EOF"))
            subprocess.run(["node", "tests/check-browser-export.mjs", str(exported), message], check=True)
        except Exception:
            print(driver.title, driver.find_element(By.TAG_NAME, "body").text[-3000:], flush=True)
            raise
