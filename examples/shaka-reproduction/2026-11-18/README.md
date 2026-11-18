# Tái hiện và sửa các issue Shaka

[Hướng dẫn tái tạo portable](REPRODUCE.md) · [Nguồn và giấy phép](NOTICE.md)


Snapshot: **16 issue mở / 15 ca upstream**; #34 và #48 cùng upstream #9268. Kiểm tra ngày 18/11/2026. Người dùng chọn hoàn tất phần chạy được trên Mac. Kết quả chưa chứng minh cả 16 lỗi gốc đã được sửa.

- **8 issue có patch đã kiểm chứng:** #38, #41, #45, #52, #53, #54, #55, #56. Phạm vi từng test và hạn chế playback nằm trong báo cáo.
- **#47:** tái hiện lỗi 6006 khi handoff tới Apple TV; legacy là workaround đã thử trên cùng phiên bản, asset và receiver.
- **#43:** xác minh ranh giới native request và cung cấp helper gia hạn URL với 10 kiểm tra; chưa xác minh khôi phục signed-CDN 410 trên Safari.
- **#34/#48, #36, #39, #46:** đã có đối chứng FairPlay công khai, một số lỗi liên quan và workaround; nguyên nhân/lỗi gốc còn chưa xác minh. **#44** chưa test iPhone thật.

| Issue | Trạng thái | Chi tiết | Bản vá / công cụ |
|---|---|---|---|
| [#56](https://github.com/chinhbui/apple-platform-issue-guide/issues/56) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-56/REPORT.md) | [fix.patch](issue-56/fix.patch), [hevc-continuity-fix.patch](issue-56/hevc-continuity-fix.patch) |
| [#55](https://github.com/chinhbui/apple-platform-issue-guide/issues/55) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-55/REPORT.md) | [fix.patch](issue-55/fix.patch) |
| [#54](https://github.com/chinhbui/apple-platform-issue-guide/issues/54) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-54/REPORT.md) | [fix.patch](issue-54/fix.patch) |
| [#53](https://github.com/chinhbui/apple-platform-issue-guide/issues/53) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-53/REPORT.md) | [fix.patch](issue-53/fix.patch) |
| [#52](https://github.com/chinhbui/apple-platform-issue-guide/issues/52) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-52/REPORT.md) | [production.patch](issue-52/production.patch) |
| [#48](https://github.com/chinhbui/apple-platform-issue-guide/issues/48) | Lỗi gốc còn chưa xác minh | [Báo cáo](issue-48/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#47](https://github.com/chinhbui/apple-platform-issue-guide/issues/47) | Workaround đã kiểm chứng | [Báo cáo](issue-47/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#46](https://github.com/chinhbui/apple-platform-issue-guide/issues/46) | Lỗi gốc còn chưa xác minh | [Báo cáo](issue-46/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#45](https://github.com/chinhbui/apple-platform-issue-guide/issues/45) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-45/REPORT.md) | [fix.patch](issue-45/fix.patch) |
| [#44](https://github.com/chinhbui/apple-platform-issue-guide/issues/44) | Chưa test iPhone; ngoài đợt Mac | [Báo cáo](issue-44/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#43](https://github.com/chinhbui/apple-platform-issue-guide/issues/43) | Mitigation ở ứng dụng | [Báo cáo](issue-43/REPORT.md) | [native-url-renewal.js](issue-43/native-url-renewal.js) |
| [#41](https://github.com/chinhbui/apple-platform-issue-guide/issues/41) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-41/REPORT.md) | [fix.patch](issue-41/fix.patch) |
| [#39](https://github.com/chinhbui/apple-platform-issue-guide/issues/39) | Lỗi gốc còn chưa xác minh | [Báo cáo](issue-39/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#38](https://github.com/chinhbui/apple-platform-issue-guide/issues/38) | Bản vá regression đã kiểm chứng | [Báo cáo](issue-38/REPORT.md) | [upstream-fix.patch](issue-38/upstream-fix.patch) |
| [#36](https://github.com/chinhbui/apple-platform-issue-guide/issues/36) | Lỗi gốc còn chưa xác minh | [Báo cáo](issue-36/REPORT.md) | [Public lab](public-fairplay/README.md) |
| [#34](https://github.com/chinhbui/apple-platform-issue-guide/issues/34) | Lỗi gốc còn chưa xác minh | [Báo cáo](issue-34/REPORT.md) | [Public lab](public-fairplay/README.md) |

## Bằng chứng chính

- #56: compiled và uncompiled AVC/HEVC đều đạt 100 frame, buffer liên tục; 100 pixel hash khớp; 136 test codec/parser/MSE và ESLint qua. [Báo cáo HEVC](issue-56/HEVC-FOLLOWUP.md), [hash của artifact](issue-56/logs/hevc-compiled-verification.json).
- Regression theo từng phạm vi: #55 4/4, #54 14/14 cùng 14 explicit-IV controls qua hai revision, #53 121/121, #52 84/84, #45 1/1, #41 3/3, #38 có 5 ca đỏ → 5 ca xanh. Đây là các bộ test khác phạm vi; không cộng thành một bộ tích hợp.
- #47 modern có hai lỗi 6006 sau AirPlay; legacy không lỗi trong 30 giây và native controls tiếp tục tiến. Đồng hồ currentTime tăng không đủ chứng minh pass. [Báo cáo](issue-47/REPORT.md).
- #52 bản 4.10.0 báo 3016; 5.2.12 đi qua encrypted → clear. Cửa sổ dài clear → encrypted vẫn có decode error 3 rồi phục hồi. Native legacy không báo lỗi trong 30 giây nhưng có độ trễ. Việc phục hồi hoặc nhãn raw state playback-progress chưa chứng minh playback liền mạch.
- MultiKey 4.16.6 legacy hoàn tất 30 vòng với 90 LICENSE HTTP 200; modern chỉ có một lần thử bị stall sau hai license. Bản 5.0.4 modern có 3016 và một license, legacy cùng phiên bản phát được. Những quan sát này chưa chứng minh nguyên nhân mất key của stream gốc.
- Live 5.1.0 native có buffering=false; ép asset MPEG-TS mã hóa sang MSE bị 4040 như định nghĩa của release. Đối chứng public second-title 4.14.10 legacy qua.

[Public FairPlay lab](public-fairplay/README.md) có cấu hình và lệnh chạy lại. Chạy **rtk proxy node examples/shaka-reproduction/2026-11-18/public-fairplay/verify-results.cjs** để kiểm tra 13 nhận định từ raw traces; kết quả ở [reviewed-results.json](public-fairplay/reviewed-results.json). Các nhận định bao gồm cả lỗi đã tái hiện và đối chứng thành công. [status.json](status.json) ghi giới hạn từng issue. Không có commit, push, deploy hay bình luận GitHub.
