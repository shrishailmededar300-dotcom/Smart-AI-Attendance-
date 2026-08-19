import os
import requests
import zipfile
import urllib3
urllib3.disable_warnings()

url = "https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_l.zip"
model_dir = os.path.expanduser("~/.insightface/models")
zip_path = os.path.join(model_dir, "buffalo_l.zip")
extract_path = os.path.join(model_dir, "buffalo_l")

os.makedirs(model_dir, exist_ok=True)
os.makedirs(extract_path, exist_ok=True)

print(f"Downloading model to {zip_path}...")
response = requests.get(url, verify=False, stream=True)
with open(zip_path, "wb") as f:
    for chunk in response.iter_content(chunk_size=1024*1024):
        if chunk:
            f.write(chunk)

print("Extracting model...")
with zipfile.ZipFile(zip_path, 'r') as zip_ref:
    zip_ref.extractall(extract_path)

print("Done!")
