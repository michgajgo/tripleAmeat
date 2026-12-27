using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

public static class BuildTrial
{
    [MenuItem("TRIPLE A/Build Linux time trial")]
    public static void Linux()
    {
        var output = System.Environment.GetEnvironmentVariable("TRIPLE_BUILD") ?? "Builds/Linux";
        System.IO.Directory.CreateDirectory(output);
        PlayerSettings.companyName = "TRIPLE A";
        PlayerSettings.productName = "TRIPLE A";
        PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
        var report = BuildPipeline.BuildPlayer(new[]{"Assets/Scenes/SampleScene.unity"},
            output+"/TripleAmeat.x86_64",BuildTarget.StandaloneLinux64,BuildOptions.None);
        if (report.summary.result!=BuildResult.Succeeded)
            throw new System.Exception("Linux build failed. See the Editor build report.");
    }
}
