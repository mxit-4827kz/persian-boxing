# راهنمای بیلد پروژه «مشت پهلوان» در Termux (اندروید)

این پروژه به‌گونه‌ای طراحی شده که بدون نیاز به سیستم سنگین و حتی مستقیم روی گوشی اندرویدی از طریق **Termux** یا **GitHub Actions** قابل بیلد باشد.

## روش ۱ (پیشنهادی): بیلد ابری از طریق GitHub Actions
به دلیل نیاز AGP 8.5.2 به محیط x86_64 برای برخی ابزارهای Android SDK (مثل `aapt2`)، سریع‌ترین راه در Termux پوش کردن پروژه به GitHub است:

```bash
pkg update && pkg install git gh -y
cd PersianBoxing
git init
git add .
git commit -m "Initial Persian Boxing 3D Android project"
gh repo create PersianBoxing --private --source=. --push
```
پس از Push، وارد تب **Actions** مخزن شوید و فایل `app-debug` را دانلود و نصب کنید.

## روش ۲: بیلد محلی در Termux (دارای Android SDK نصب‌شده)
اگر `openjdk-17`، `gradle` و Android SDK (Build-Tools 34 و Platform 34) را روی Termux نصب کرده‌اید:

```bash
pkg install openjdk-17 gradle -y
export ANDROID_HOME=$HOME/android-sdk
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools

cd PersianBoxing
gradle assembleDebug --no-daemon
```
آینه‌های گوگل و علی‌بابا از پیش در `settings.gradle` قرار داده شده‌اند تا خطای **429 Maven Central** رخ ندهد.

فایل نهایی APK در مسیر زیر تولید می‌شود:
```text
app/build/outputs/apk/debug/app-debug.apk
```
