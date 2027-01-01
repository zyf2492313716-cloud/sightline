# Sightline — opponent-first VALORANT scout desk

Sightline turns GRID's open VALORANT event feed into a scouting workspace for Cloud9's VCT Americas 2025 season. It opens on the opponent, not on a research essay: pick a team, map and side, read one graded priority, inspect where that opponent casts utility, check their recorded Operator/Odin engagements, and send the rounds worth watching to a review queue that exports as Markdown.

Built for the **Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026**, Category 1 (VALORANT / Game Changers).

**Try Sightline:** [Live app](https://zyf2492313716-cloud.github.io/sightline/web/) · [100-second demo](https://zyf2492313716-cloud.github.io/sightline/watch.html) · [Prepared 20-round review queue](https://zyf2492313716-cloud.github.io/sightline/web/#view=review&queue=W1siMjg0MzA2OS04NzZlNDU2OC1yMTkiLCJ1dGlsaXR5IiwiMjAyNS0wOC0zMCIsIkNsb3VkOSB2cyBOUkciLDMsMTksImF0dGFjayIsMSwiTlJHIiwibG90dXMiLCJwbGFudGVkIMK3IHdvbiIsWyJHcmFkZSBCIMK3IDI3LzMwICg5MC4wJSkgdnMgNzYvMTA0ICg3My4xJSkgwrcgKzE2LjkgcHRzIMK3IDMgc2VyaWVzIiwiVXRpbGl0eSBtYXAgwrcgUmF6b3J2aW5lIChwbGFjZWFibGUpIMK3IFZ5c2UgwrcgYWxsIHRpbWVzIMK3IGNlbGwgMjMsMjQgwrcgMSBjYXN0IGluIHRoaXMgcm91bmQiXSxbIk9wcG9uZW50IGJyaWVmIMK3IEF0dGFjayBwbGFudCByYXRlIMK3IE5SRyBvbiBMb3R1cyDCtyBhdHRhY2siLCJVdGlsaXR5IG1hcCDCtyBOUkcgwrcgTG90dXMgwrcgYXR0YWNrIMK3IFZ5c2UgwrcgUmF6b3J2aW5lIMK3IGFsbCB0aW1lcyDCtyBjZWxsIDIzLDI0Il0sIjI4NDMwNjkiLCI4NzZlNDU2OC03MGM1LTQ4ZjUtYjU1NS05YTRiYjY4OGRmNGEiXSxbIjI3NzU5NTMtOGVlYTZhYjItcjE3IiwidXRpbGl0eSIsIjIwMjUtMDMtMjEiLCJDbG91ZDkgdnMgTlJHIiwxLDE3LCJhdHRhY2siLDAsIk5SRyIsImxvdHVzIiwicGxhbnRlZCDCtyBsb3N0IixbIkdyYWRlIEIgwrcgMjcvMzAgKDkwLjAlKSB2cyA3Ni8xMDQgKDczLjElKSDCtyArMTYuOSBwdHMgwrcgMyBzZXJpZXMiLCJVdGlsaXR5IG1hcCDCtyBSYXpvcnZpbmUgKHBsYWNlYWJsZSkgwrcgVnlzZSDCtyBhbGwgdGltZXMgwrcgY2VsbCAyMywyNCDCtyAxIGNhc3QgaW4gdGhpcyByb3VuZCJdLFsiT3Bwb25lbnQgYnJpZWYgwrcgQXR0YWNrIHBsYW50IHJhdGUgwrcgTlJHIG9uIExvdHVzIMK3IGF0dGFjayIsIlV0aWxpdHkgbWFwIMK3IE5SRyDCtyBMb3R1cyDCtyBhdHRhY2sgwrcgVnlzZSDCtyBSYXpvcnZpbmUgwrcgYWxsIHRpbWVzIMK3IGNlbGwgMjMsMjQiXSwiMjc3NTk1MyIsIjhlZWE2YWIyLTNkYzQtNGZlMS05ZjAxLTAyOGIwYjg1ODliZCJdLFsiMjc3NTk1My04ZWVhNmFiMi1yMTYiLCJ1dGlsaXR5IiwiMjAyNS0wMy0yMSIsIkNsb3VkOSB2cyBOUkciLDEsMTYsImF0dGFjayIsMSwiTlJHIiwibG90dXMiLCJwbGFudGVkIMK3IHdvbiIsWyJHcmFkZSBCIMK3IDI3LzMwICg5MC4wJSkgdnMgNzYvMTA0ICg3My4xJSkgwrcgKzE2LjkgcHRzIMK3IDMgc2VyaWVzIiwiVXRpbGl0eSBtYXAgwrcgUmF6b3J2aW5lIChwbGFjZWFibGUpIMK3IFZ5c2UgwrcgYWxsIHRpbWVzIMK3IGNlbGwgMjMsMjQgwrcgMSBjYXN0IGluIHRoaXMgcm91bmQiXSxbIk9wcG9uZW50IGJyaWVmIMK3IEF0dGFjayBwbGFudCByYXRlIMK3IE5SRyBvbiBMb3R1cyDCtyBhdHRhY2siLCJVdGlsaXR5IG1hcCDCtyBOUkcgwrcgTG90dXMgwrcgYXR0YWNrIMK3IFZ5c2UgwrcgUmF6b3J2aW5lIMK3IGFsbCB0aW1lcyDCtyBjZWxsIDIzLDI0Il0sIjI3NzU5NTMiLCI4ZWVhNmFiMi0zZGM0LTRmZTEtOWYwMS0wMjhiMGI4NTg5YmQiXSxbIjI3NDg3NDYtNjcyOTNmMjMtcjgiLCJ1dGlsaXR5IiwiMjAyNS0wMS0xOCIsIk5SRyB2cyBDbG91ZDkiLDIsOCwiYXR0YWNrIiwxLCJOUkciLCJsb3R1cyIsInBsYW50ZWQgwrcgd29uIixbIkdyYWRlIEIgwrcgMjcvMzAgKDkwLjAlKSB2cyA3Ni8xMDQgKDczLjElKSDCtyArMTYuOSBwdHMgwrcgMyBzZXJpZXMiLCJVdGlsaXR5IG1hcCDCtyBSYXpvcnZpbmUgKHBsYWNlYWJsZSkgwrcgVnlzZSDCtyBhbGwgdGltZXMgwrcgY2VsbCAyMywyNCDCtyAxIGNhc3QgaW4gdGhpcyByb3VuZCJdLFsiT3Bwb25lbnQgYnJpZWYgwrcgQXR0YWNrIHBsYW50IHJhdGUgwrcgTlJHIG9uIExvdHVzIMK3IGF0dGFjayIsIlV0aWxpdHkgbWFwIMK3IE5SRyDCtyBMb3R1cyDCtyBhdHRhY2sgwrcgVnlzZSDCtyBSYXpvcnZpbmUgwrcgYWxsIHRpbWVzIMK3IGNlbGwgMjMsMjQiXSwiMjc0ODc0NiIsIjY3MjkzZjIzLWVjMDQtNDc3NC1hMTA1LTlmY2I2YWZkY2E4MSJdLFsiMjg0MzA2OS04NzZlNDU2OC1yMiIsInNlbGYiLCIyMDI1LTA4LTMwIiwiQ2xvdWQ5IHZzIE5SRyIsMywyLCJhdHRhY2siLDAsIkNsb3VkOSIsImxvdHVzIiwiIixbIkxvc3QgZXZlbi1wbGF5ZXIgTG90dXMgQiBwb3N0LXBsYW50ICgydjIgYXQgcGxhbnQsIG9wcG9uZW50IGZpcnN0IGJsb29kKSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyODQzMDY5IiwiODc2ZTQ1NjgtNzBjNS00OGY1LWI1NTUtOWE0YmI2ODhkZjRhIl0sWyIyODQzMDYyLWUxODA0MWNhLXIxNiIsInNlbGYiLCIyMDI1LTA4LTIyIiwiQ2xvdWQ5IHZzIFNlbnRpbmVscyIsMywxNiwiYXR0YWNrIiwwLCJDbG91ZDkiLCJsb3R1cyIsIiIsWyJMb3N0IGV2ZW4tcGxheWVyIExvdHVzIEIgcG9zdC1wbGFudCAoNXY1IGF0IHBsYW50KSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyODQzMDYyIiwiZTE4MDQxY2EtOWQ2YS00NmNmLWEwNjQtZmZlYWZjM2MwZTMyIl0sWyIyODQzMDYyLWUxODA0MWNhLXIxMyIsInNlbGYiLCIyMDI1LTA4LTIyIiwiQ2xvdWQ5IHZzIFNlbnRpbmVscyIsMywxMywiYXR0YWNrIiwwLCJDbG91ZDkiLCJsb3R1cyIsIiIsWyJMb3N0IGV2ZW4tcGxheWVyIExvdHVzIEIgcG9zdC1wbGFudCAoNXY1IGF0IHBsYW50KSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyODQzMDYyIiwiZTE4MDQxY2EtOWQ2YS00NmNmLWEwNjQtZmZlYWZjM2MwZTMyIl0sWyIyODQzMDYwLTg0OTYwZjM4LXIxMyIsInNlbGYiLCIyMDI1LTA4LTIxIiwiTGV2aWF0w6FuIEVzcG9ydHMgdnMgQ2xvdWQ5IiwzLDEzLCJhdHRhY2siLDAsIkNsb3VkOSIsImxvdHVzIiwiIixbIkxvc3QgZXZlbi1wbGF5ZXIgTG90dXMgQiBwb3N0LXBsYW50ICg1djUgYXQgcGxhbnQpIl0sWyJTZWxmIHNjb3V0IMK3IENsb3VkOSBvbiBMb3R1cyDCtyBsb3N0IGV2ZW4tcGxheWVyIEIgcGxhbnRzIl0sIjI4NDMwNjAiLCI4NDk2MGYzOC04YTBlLTQ2NjktOTA2MC0xNjFmYjY4OTFkNTQiXSxbIjI4MTk3MDQtMWUzNjgyNDQtcjciLCJzZWxmIiwiMjAyNS0wOC0xNyIsIkcyIEVzcG9ydHMgdnMgQ2xvdWQ5IiwyLDcsImF0dGFjayIsMCwiQ2xvdWQ5IiwibG90dXMiLCIiLFsiTG9zdCBldmVuLXBsYXllciBMb3R1cyBCIHBvc3QtcGxhbnQgKDV2NSBhdCBwbGFudCkiXSxbIlNlbGYgc2NvdXQgwrcgQ2xvdWQ5IG9uIExvdHVzIMK3IGxvc3QgZXZlbi1wbGF5ZXIgQiBwbGFudHMiXSwiMjgxOTcwNCIsIjFlMzY4MjQ0LTA2ZTgtNGYxMS1hZTJmLWQwODM2NGY4NjZjOSJdLFsiMjgxOTY5MC0zY2I4Y2RhMS1yNSIsInNlbGYiLCIyMDI1LTA4LTAyIiwiU2VudGluZWxzIHZzIENsb3VkOSIsMiw1LCJhdHRhY2siLDAsIkNsb3VkOSIsImxvdHVzIiwiIixbIkxvc3QgZXZlbi1wbGF5ZXIgTG90dXMgQiBwb3N0LXBsYW50ICg1djUgYXQgcGxhbnQpIl0sWyJTZWxmIHNjb3V0IMK3IENsb3VkOSBvbiBMb3R1cyDCtyBsb3N0IGV2ZW4tcGxheWVyIEIgcGxhbnRzIl0sIjI4MTk2OTAiLCIzY2I4Y2RhMS1kZTJiLTRhZWYtYmUxNC1iYzJkMTllMmVlYjUiXSxbIjI3NzU5NzAtZTdkNWMwMGQtcjciLCJzZWxmIiwiMjAyNS0wNC0wNyIsIkNsb3VkOSB2cyBNSUJSIiwyLDcsImF0dGFjayIsMCwiQ2xvdWQ5IiwibG90dXMiLCIiLFsiTG9zdCBldmVuLXBsYXllciBMb3R1cyBCIHBvc3QtcGxhbnQgKDR2NCBhdCBwbGFudCwgQ2xvdWQ5IGZpcnN0IGJsb29kKSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyNzc1OTcwIiwiZTdkNWMwMGQtOTNmOS00OGU1LWFiYjYtMmZlZTFjNzAxMjVmIl0sWyIyNzc1OTcwLWU3ZDVjMDBkLXI2Iiwic2VsZiIsIjIwMjUtMDQtMDciLCJDbG91ZDkgdnMgTUlCUiIsMiw2LCJhdHRhY2siLDAsIkNsb3VkOSIsImxvdHVzIiwiIixbIkxvc3QgZXZlbi1wbGF5ZXIgTG90dXMgQiBwb3N0LXBsYW50ICg0djQgYXQgcGxhbnQsIG9wcG9uZW50IGZpcnN0IGJsb29kKSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyNzc1OTcwIiwiZTdkNWMwMGQtOTNmOS00OGU1LWFiYjYtMmZlZTFjNzAxMjVmIl0sWyIyNzc1OTcwLWU3ZDVjMDBkLXI0Iiwic2VsZiIsIjIwMjUtMDQtMDciLCJDbG91ZDkgdnMgTUlCUiIsMiw0LCJhdHRhY2siLDAsIkNsb3VkOSIsImxvdHVzIiwiIixbIkxvc3QgZXZlbi1wbGF5ZXIgTG90dXMgQiBwb3N0LXBsYW50ICg1djUgYXQgcGxhbnQpIl0sWyJTZWxmIHNjb3V0IMK3IENsb3VkOSBvbiBMb3R1cyDCtyBsb3N0IGV2ZW4tcGxheWVyIEIgcGxhbnRzIl0sIjI3NzU5NzAiLCJlN2Q1YzAwZC05M2Y5LTQ4ZTUtYWJiNi0yZmVlMWM3MDEyNWYiXSxbIjI3NDg3NTQtZmZmYjZiZjQtcjYiLCJzZWxmIiwiMjAyNS0wMS0yNCIsIkNsb3VkOSB2cyBNSUJSIiwxLDYsImF0dGFjayIsMCwiQ2xvdWQ5IiwibG90dXMiLCIiLFsiTG9zdCBldmVuLXBsYXllciBMb3R1cyBCIHBvc3QtcGxhbnQgKDR2NCBhdCBwbGFudCwgQ2xvdWQ5IGZpcnN0IGJsb29kKSJdLFsiU2VsZiBzY291dCDCtyBDbG91ZDkgb24gTG90dXMgwrcgbG9zdCBldmVuLXBsYXllciBCIHBsYW50cyJdLCIyNzQ4NzU0IiwiZmZmYjZiZjQtNTQ5Yi00NDVhLWE2ODAtOTBlYjFhNTI0MjIxIl0sWyIyNzc1OTg2LWRjZjYzMTcwLXIyOCIsIndlYXBvbiIsIjIwMjUtMDQtMjYiLCJDbG91ZDkgdnMgRXZpbCBHZW5pdXNlcyAoMSkiLDIsMjgsImRlZmVuc2UiLDEsIkV2aWwgR2VuaXVzZXMiLCJpY2Vib3giLCIiLFsiV2VhcG9uIGVuZ2FnZW1lbnRzIMK3IE9wZXJhdG9yIMK3IEV2aWwgR2VuaXVzZXMgb24gSWNlYm94IMK3IGRlZmVuc2UgwrcgMSBraWxsIChvcGVuaW5nIGtpbGwpLCAxIGRhbWFnZSBldmVudCAoMTUwIGRtZykiXSxbIldlYXBvbiBlbmdhZ2VtZW50cyDCtyBFdmlsIEdlbml1c2VzIMK3IEljZWJveCDCtyBkZWZlbnNlIMK3IE9wZXJhdG9yIl0sIjI3NzU5ODYiLCJkY2Y2MzE3MC0zZDFhLTRlODYtYmQ5Ny1iMzNiMjhkZWFiZWEiXSxbIjI3NzU5ODYtZGNmNjMxNzAtcjI0Iiwid2VhcG9uIiwiMjAyNS0wNC0yNiIsIkNsb3VkOSB2cyBFdmlsIEdlbml1c2VzICgxKSIsMiwyNCwiZGVmZW5zZSIsMSwiRXZpbCBHZW5pdXNlcyIsImljZWJveCIsIiIsWyJXZWFwb24gZW5nYWdlbWVudHMgwrcgT3BlcmF0b3IgwrcgRXZpbCBHZW5pdXNlcyBvbiBJY2Vib3ggwrcgZGVmZW5zZSDCtyAwIGtpbGxzLCAxIGRhbWFnZSBldmVudCAoMTIwIGRtZykiXSxbIldlYXBvbiBlbmdhZ2VtZW50cyDCtyBFdmlsIEdlbml1c2VzIMK3IEljZWJveCDCtyBkZWZlbnNlIMK3IE9wZXJhdG9yIl0sIjI3NzU5ODYiLCJkY2Y2MzE3MC0zZDFhLTRlODYtYmQ5Ny1iMzNiMjhkZWFiZWEiXSxbIjI3NzU5ODYtZGNmNjMxNzAtcjIzIiwid2VhcG9uIiwiMjAyNS0wNC0yNiIsIkNsb3VkOSB2cyBFdmlsIEdlbml1c2VzICgxKSIsMiwyMywiZGVmZW5zZSIsMSwiRXZpbCBHZW5pdXNlcyIsImljZWJveCIsIiIsWyJXZWFwb24gZW5nYWdlbWVudHMgwrcgT3BlcmF0b3IgwrcgRXZpbCBHZW5pdXNlcyBvbiBJY2Vib3ggwrcgZGVmZW5zZSDCtyAyIGtpbGxzIChvcGVuaW5nIGtpbGwpLCAyIGRhbWFnZSBldmVudHMgKDI2MSBkbWcpIl0sWyJXZWFwb24gZW5nYWdlbWVudHMgwrcgRXZpbCBHZW5pdXNlcyDCtyBJY2Vib3ggwrcgZGVmZW5zZSDCtyBPcGVyYXRvciJdLCIyNzc1OTg2IiwiZGNmNjMxNzAtM2QxYS00ZTg2LWJkOTctYjMzYjI4ZGVhYmVhIl0sWyIyNzc1OTg2LWRjZjYzMTcwLXIyMSIsIndlYXBvbiIsIjIwMjUtMDQtMjYiLCJDbG91ZDkgdnMgRXZpbCBHZW5pdXNlcyAoMSkiLDIsMjEsImRlZmVuc2UiLDAsIkV2aWwgR2VuaXVzZXMiLCJpY2Vib3giLCIiLFsiV2VhcG9uIGVuZ2FnZW1lbnRzIMK3IE9wZXJhdG9yIMK3IEV2aWwgR2VuaXVzZXMgb24gSWNlYm94IMK3IGRlZmVuc2UgwrcgMiBraWxscywgMiBkYW1hZ2UgZXZlbnRzICgyMzYgZG1nKSJdLFsiV2VhcG9uIGVuZ2FnZW1lbnRzIMK3IEV2aWwgR2VuaXVzZXMgwrcgSWNlYm94IMK3IGRlZmVuc2UgwrcgT3BlcmF0b3IiXSwiMjc3NTk4NiIsImRjZjYzMTcwLTNkMWEtNGU4Ni1iZDk3LWIzM2IyOGRlYWJlYSJdLFsiMjc3NTk4Ni1kY2Y2MzE3MC1yMjAiLCJ3ZWFwb24iLCIyMDI1LTA0LTI2IiwiQ2xvdWQ5IHZzIEV2aWwgR2VuaXVzZXMgKDEpIiwyLDIwLCJkZWZlbnNlIiwwLCJFdmlsIEdlbml1c2VzIiwiaWNlYm94IiwiIixbIldlYXBvbiBlbmdhZ2VtZW50cyDCtyBPcGVyYXRvciDCtyBFdmlsIEdlbml1c2VzIG9uIEljZWJveCDCtyBkZWZlbnNlIMK3IDEga2lsbCAob3BlbmluZyBraWxsKSwgMSBkYW1hZ2UgZXZlbnQgKDEyNSBkbWcpIl0sWyJXZWFwb24gZW5nYWdlbWVudHMgwrcgRXZpbCBHZW5pdXNlcyDCtyBJY2Vib3ggwrcgZGVmZW5zZSDCtyBPcGVyYXRvciJdLCIyNzc1OTg2IiwiZGNmNjMxNzAtM2QxYS00ZTg2LWJkOTctYjMzYjI4ZGVhYmVhIl0sWyIyNzc1OTg2LWRjZjYzMTcwLXIxNiIsIndlYXBvbiIsIjIwMjUtMDQtMjYiLCJDbG91ZDkgdnMgRXZpbCBHZW5pdXNlcyAoMSkiLDIsMTYsImRlZmVuc2UiLDEsIkV2aWwgR2VuaXVzZXMiLCJpY2Vib3giLCIiLFsiV2VhcG9uIGVuZ2FnZW1lbnRzIMK3IE9wZXJhdG9yIMK3IEV2aWwgR2VuaXVzZXMgb24gSWNlYm94IMK3IGRlZmVuc2UgwrcgMiBraWxscyAob3BlbmluZyBraWxsKSwgMiBkYW1hZ2UgZXZlbnRzICgzMDAgZG1nKSJdLFsiV2VhcG9uIGVuZ2FnZW1lbnRzIMK3IEV2aWwgR2VuaXVzZXMgwrcgSWNlYm94IMK3IGRlZmVuc2UgwrcgT3BlcmF0b3IiXSwiMjc3NTk4NiIsImRjZjYzMTcwLTNkMWEtNGU4Ni1iZDk3LWIzM2IyOGRlYWJlYSJdXQ) · [JetBrains engineering evidence](https://github.com/zyf2492313716-cloud/sightline/blob/main/AI_SHOWCASE.md)

**Judge path (about 60 seconds):**
1. Open the live app. It loads NRG on Lotus, attack, with the grade-B plant-rate comparison and its 30 contributing rounds.
2. Select cell 23, 24 on the Utility map to isolate the four Razorvine rounds that sit inside that brief.
3. Open the prepared review queue to see a curated 20-round example across three groups, with four merged cards keeping both reasons, then download the Markdown export. The same export is committed at [`docs/examples/sightline-review-queue.md`](docs/examples/sightline-review-queue.md). Adding all rounds from the default priority card is a separate path that fills 30 unique rounds.
4. Open the **Worked example: 5 defensive rounds** box on the default scout card, or read the [worked defensive review](docs/examples/nrg-lotus-defensive-review.md): Cloud9 won 11 of 30 defensive rounds against NRG's Lotus attack, and 10 of those 11 wins came after the plant. Round 11 is the lead clip: Cloud9 led 3v1 at 0:46 and lost. The page links a five-round review queue built for contrast, with the counts, limits and verification command beside it. The five-round queue watches 5 of 30 rounds and covers 5 of 7 rounds named by the four review categories (4 of 6 ahead-loss, behind-win and no-plant rounds); a random five-round draw averages 1.17 targets, with an exact 0.015% chance of matching five. That is post hoc coverage of the stated pick rules, not coaching impact; see [`docs/examples/nrg-lotus-queue-coverage.md`](docs/examples/nrg-lotus-queue-coverage.md) and `python3 pipeline/queue_coverage.py --check`.

**Current demo:** [100-second, 1080p narrated walkthrough](https://zyf2492313716-cloud.github.io/sightline/watch.html) of the R15 build, also served as a [release asset](https://github.com/zyf2492313716-cloud/sightline/releases/download/v9-demo/sightline-main-demo.mp4). It follows one review path: featured NRG Lotus brief and seven-bin limit, contributing rounds, five-round worked queue, clip-ready practice block, then the passing R15 regression checks. The earlier six-view rebuild is archived on the [v7 release](https://github.com/zyf2492313716-cloud/sightline/releases/tag/v7-demo) and the R14 cut on the [v8 release](https://github.com/zyf2492313716-cloud/sightline/releases/tag/v8-demo). Narration is synthetic; app captures are real R15 screens.

![Sightline opponent scout — NRG on Lotus attack](docs/screenshots/opponent-scout.png)

## What a coach gets in the first minute

The default view is **NRG on Lotus, attack**, with the priority read already loaded:

> **NRG plant Lotus in 27 of 30 attack rounds.** 27/30 (90.0%) vs 76/104 (73.1%) map-matched across other opponents on Lotus, +16.9 points, three series, grade B. Open the 30 rounds or add them to the review queue.

Around that read the same screen carries the plant heatmap with sample size and hottest cluster, attack win rate, post-plant conversion, first-blood rate, plant tempo and a short "what the tape says" panel. The point is to answer "what do we prepare for" before a coach opens a VOD.

Six views share one URL state and one visual language:

| View | What it answers | Honest limit on the screen |
|---|---|---|
| **Opponent scout** | Plant/first-blood/death/utility heatmaps, tempo, conversion, player table, one graded priority per slice | Grades and sample counts are shown with every read; no grade A exists in this observational scan |
| **Utility map** | Where an opponent's agent casts each ability, by map, side, agent, ability, time bucket and map cell | Marks are the **caster's position at activation**, not the deployed object's landing point |
| **Weapon engagements** | Recorded Operator/Odin kills and damage by opponent, map, side, player, agent and round | The feed has no buy-phase inventory; rates are observed engagements over all eligible rounds, not purchases or holds |
| **Review queue** | Rounds collected from utility, weapon, self-scout and brief views; grouped by opponent/map/side; Markdown export | Deduplicated by round id while keeping every reason and filter that matched; limits travel with the export |
| **Self scout** | Cloud9's Lotus B post-plant finding and the 10 lost even-player B rounds as a review target | Exploratory; cluster bootstrap crosses zero after standardisation; not causal |
| **Methods** | Coordinate and denominator rules, evidence grades, findings scan coverage, holdout backtest links | States what the feed cannot support |

## Utility map

`pipeline/tactics.py` joins GRID's ability supplements to rounds by game and timestamp. It parses **33,144 casts** into **1,628 utility slices** across team, map, side, agent and ability for **965 rounds** and **10 maps** in the 19 Cloud9 series.

- Default preference is placeable utility (Trapwire, Alarm Bot, Nanoswarm, Turret, Shear, Razorvine, Trademark, Boom Bot, Cyber Cage), then recon, smokes, flashes, stall and other.
- Filters: opponent, map, side, agent, ability and time bucket (before barrier, 0–30s, 30–60s, 60s+). Clicking any bin on the map narrows the round list to that cell.
- Counts: total casts, rounds with at least one cast, **eligible rounds** (rounds where that agent was on the roster for that team/map/side), series, player breakdown, ability leaderboard and a round-level event list.
- Repeated casts in a round increase the cast count but count **once** toward round frequency. The round percentage denominator is eligible agent-rounds, not all team rounds.
- Coordinates are the caster's world position at activation, transformed with Riot's published per-map transform and binned to 36 × 36. The screen says **cast origins, not landing points** because the feed does not contain the deployed object's position.
- 158 supplement rows were skipped for missing timestamp, game, round, player or usable coordinate; they are not redistributed.

Method and limits: [docs/tactics.md](docs/tactics.md).

![Sightline utility map — cast origins](docs/screenshots/utility-map.png)

## Weapon engagements

The view is named **Weapon engagements**, not a purchase tracker. It reads recorded Operator and Odin kills from `player-killed-player` and damage from `player-damaged-player` across **44 team-map-side slices**. It reports:

- observed kills, kill rounds, damage events, damage rounds, observed engagement rounds, eligible rounds, series, opening kills and a player/agent table with average event time;
- event locations binned to 36 × 36, a per-round kill timeline and the contributing rounds with add-to-review buttons.

`rounds` is the union of kill rounds and damage rounds, so a kill and its damage in the same round count once. Every rate divides by **all eligible rounds on that team, map and side**, not by rounds where the weapon was held. The feed has no buy-phase inventory, so zero observed engagements never means "zero purchases". In the sample there are 118 recorded Operator kills and 36 recorded Odin kills; for example, NRG's Lotus attack Odin row shows 11 kills in 5 kill rounds and 7 observed engagement rounds out of 30 eligible attack rounds, all by brawk on Vyse.

![Sightline weapon engagements — observed Operator engagements](docs/screenshots/weapon-usage.png)

## Opponent brief and review queue

The findings engine (`pipeline/opponent_findings.py`) scans 190 team-map-metric comparisons across 38 opponent-map samples and applies the same sample floors to the observed sample and its map-matched comparator (other opponents on the same map and side/metric). 17 comparisons pass; 5 samples yield an eligible row; nothing reaches grade A because the scan has no held-out or pre-registered test and no multiplicity correction. The featured row is NRG Lotus attack plant rate (27/30 vs 76/104, +16.9 points, grade B). The next rows are MIBR Lotus attack win rate (6/22, −30.8 points, C), MIBR Lotus attack plant rate (12/22, −26.7, C), MIBR Pearl attack win rate (15/24, +20.8, C) and one monitor-only Evil Geniuses Fracture retake row (5/8, grade D, not counted as eligible).

Every utility slice, weapon slice and scout brief can add its rounds to the review queue. The queue deduplicates by round id, merges every reason and filter that matched, groups rounds by team/map/side, survives reload in `localStorage`, and exports Markdown with coverage, date range, series counts, filters and the limits above. **Copy share link** packs the queued rounds into the URL itself (`#view=review&queue=...`), so a second analyst can open the same queue in a fresh browser without an account or server. A round-trip check restores all 20 rounds, 24 reasons and the series identity behind each card; above 8,000 characters the page warns, shows the exact length, relabels the button `Copy long link (N chars)` and points to Markdown export. Invalid rows in a shared link are skipped with a visible count. The self-scout view adds the 10 lost even-player Lotus B rounds from the exploratory finding; a real downloaded export is in [`docs/examples/sightline-review-queue.md`](docs/examples/sightline-review-queue.md). **Download practice block** turns the ordered queue into a clip-ready review agenda with round IDs, recorded event lines, a proposed 10-minute agenda, one bounded VOD question per card anchored to recorded events, `VOD in/out` slots, blank `Observation / Repeat change / Owner / Success check` fields and the limits carried with every round; the five-round example is [`docs/examples/sightline-practice-block.md`](docs/examples/sightline-practice-block.md).

![Sightline review queue grouped by opponent, map and side](docs/screenshots/review-queue-workflow.png)

## Self scout and methods

The self-scout finding is still available, below the opponent workflow instead of in front of it. Cloud9 converted 10 of 24 Lotus B post-plants (41.7%) versus 61 of 91 on A + C (67.0%). At the plant, B reached a man advantage less often (5/24 vs 44/91); direct standardisation narrows the raw 25.4-point gap to 12.7 points, and the series-cluster bootstrap interval for the standardised gap crosses zero. The even-player cell (4/14 vs 15/23) is presented as a review target with 10 lost rounds and a testable hypothesis, not a causal claim. The finding also carries a direct `Review all 14 lost B-site rounds` link so the full lost-B set is one click away. Full numbers and checks live in [docs/validation.md](docs/validation.md) and `web/data/site_conversion.json`.

The Methods view explains the coordinate rules, denominator rules, evidence grades, scan coverage and holdout check. The chronological holdout only supports attack plant rate: MAE 10.6 vs 14.8 points, paired cluster bootstrap difference −4.2 points (95% CI −5.8 to −2.8); attack win rate and defense did not clear the baseline.

## Usability and accessibility checks

The R10–R15 browser passes cover failure isolation (a missing optional data file no longer blocks the app), state sync (switching team keeps the selected side; defense never falls back to an attack brief; hash changes update team, map, side and layer controls), keyboard use (the utility map arrow keys land on the populated top bin; modal focus is trapped, restored on close and the background is inert), history and deep links (`Back`/`Forward` move between views; `#finding=lotus-b` survives a reload), queue safety (shared links skip invalid rows with a visible count; a full queue reports zero new rounds; long links are labelled and warned), readable contrast (minimum 5.04:1 on measured surfaces), 44px touch targets at 390px and reduced-motion CSS. `pipeline/test_ux_regressions.py` reproduces the 15-item audit in a real browser and `pipeline/test_coach_flow.py` covers the reviewer click path.

A non-human usability check was run on 2026-12-31: an external general model (StepFun step-5) role-played a Cloud9 analyst in a fresh browser using only visible page text and controls. It completed the five review tasks in 23 actions, built a 50-round queue, exported a 17,837-byte Markdown review sheet and copied a 50-round share link. All three harness runs are reported, including the two that failed before the harness and app fixes. This is a model rollout and usability smoke test, not a human coach study or validation. A later R15 pass added two persona-prompted external model reviews (hackathon-judge and VCT-analyst lenses); their concrete suggestions (clip-ready VOD fields, bounded questions, proposed agenda wording, story tightening) were applied, and the scores remain model opinions, not human validation. Details and limits are in [docs/validation.md](docs/validation.md#model-run-usability-check-non-human) and [docs/validation.md](docs/validation.md#r15-persona-prompted-external-model-reviews-non-human).

## Data and methodology

- **Source:** `cloud9esports/stl-hackathon-2026-grid-starter` (GRID open data from the hackathon). Cloud9's 19 series in `val/series.csv` were filtered to Cloud9 matches: 965 rounds across ten maps.
- **Raw data stays out of the repo.** `web/data/scout.json` holds aggregate counts and 36 × 36 bins; `web/data/tactics.json` holds aggregate utility/weapon slices and round-level event summaries (~8.2 MB, ~0.54 MB gzipped). Raw events and supplements are never committed.
- **Coordinates:** `u = world_y * xMultiplier + xScalarToAdd`, `v = world_x * yMultiplier + yScalarToAdd` from `valorant-api.com` map metadata, then binned to 36 × 36. All 677 plant positions were overlaid on the ten radar images in `docs/validation.md`; Fracture has a separate mirror check.
- **Timing:** seconds after `round-ended-freezetime` (barrier drop, after the buy phase). Negative times appear in a small number of supplement rows and are labelled "before barrier" rather than clipped.
- **Ability groups:** placeable, recon, smokes, flashes, stall, other. Ability ids come from GRID; labels are mapped in `pipeline/tactics.py`.
- **Weapons:** Operator and Odin only, from recorded kills and damage. No inventory or purchase inference.
- **Radars and data:** Riot public VALORANT map art via `valorant-api.com`; event data from GRID via the Cloud9 starter repository.

## Run it locally

```bash
# 1. scout desk aggregates (needs zstandard, Pillow)
python3 pipeline/build_scout.py

# 2. Lotus site finding, replay audit, bootstrap and sensitivity checks
STL_DATA_DIR=../grid-data python3 pipeline/site_conversion.py

# 3. chronological holdout backtest
STL_DATA_DIR=../grid-data python3 pipeline/backtest.py

# 4. opponent brief scan
STL_DATA_DIR=../grid-data python3 pipeline/opponent_findings.py

# 5. utility cast-origin and weapon-engagement slices
STL_DATA_DIR=../grid-data python3 pipeline/tactics.py

# 6. regression checks
python3 pipeline/test_findings.py
python3 pipeline/test_tactics.py
python3 pipeline/test_review_share.py   # fresh-browser share-link round trip; needs Playwright
python3 pipeline/test_coach_flow.py      # full reviewer click path; needs Playwright
python3 pipeline/test_ux_regressions.py  # R-01..R-15 UX/accessibility checks; needs Playwright

# 7. serve the static site
python3 -m http.server 8100 --directory web
# open http://127.0.0.1:8100
```

A one-page reproducibility manifest with commands, output hashes, eligibility counts and the "does not prove" box is in [`docs/reproducibility.md`](docs/reproducibility.md).

The pipeline expects the GRID data clone at `../grid-data` relative to the repo root (override with `STL_DATA_DIR`). The deployed site is static.

## Stack

- **Data pipeline:** Python 3 (zstandard, Pillow), no framework.
- **Frontend:** hand-written HTML, CSS and vanilla JavaScript with Canvas 2D; no build step, no client-side dependencies or trackers. Six views share URL-hash state; opening a utility slice, weapon slice or brief restores the filters. The prepared 20-round share link is checked by `pipeline/test_review_share.py` in a fresh browser and after reload: 20 unique rounds, 3 groups, 10 series, 24 reasons kept.
- **JetBrains:** IntelliJ IDEA 2026.3.2 with JetBrains Air in IDEs and Junie Lite (free tier) was used for a real review session that found stale claims and a monitor-comparator bug in `pipeline/opponent_findings.py`, adding a two-line comparator floor gate. Evidence, prompts, transcript, screenshots and before/after data are in [`AI_SHOWCASE.md`](AI_SHOWCASE.md); earlier inspection notes are in `docs/jetbrains-workflow.md`.

## Repository layout

```
pipeline/build_scout.py       # GRID -> 36x36 scout aggregates -> web/data/scout.json
pipeline/site_conversion.py   # Lotus site split, Wilson intervals -> web/data/site_conversion.json
pipeline/opponent_findings.py # opponent-map scan, ranking -> web/data/findings.json
pipeline/backtest.py          # chronological holdout check -> web/data/backtest.json
pipeline/tactics.py           # utility cast origins, weapon engagements -> web/data/tactics.json
pipeline/test_findings.py     # regression checks for findings JSON, docs and comparator floors
pipeline/test_review_share.py # fresh-browser round trip for the prepared share link
web/index.html                # six-view scout workspace
web/styles.css                # dark tactical theme
web/app.js                    # state, routing, heatmaps, utility/weapon/review views
web/data/*.json               # aggregates only (no raw events)
web/img/maps/*.png            # VALORANT radar art
docs/tactics.md               # utility/weapon definitions and limits
docs/validation.md            # finding, radar check, backtest, terms and limits
docs/screenshots/             # README + Devpost screenshots
docs/jetbrains-workflow.md    # JetBrains tool usage
docs/jetbrains/               # Air + Junie session prompt log and raw transcript
AI_SHOWCASE.md                # Best AI-Powered Workflow Story evidence
```

## License

MIT — see `LICENSE`. VALORANT map art and GRID data remain subject to their owners' terms; no raw GRID events are redistributed here.
