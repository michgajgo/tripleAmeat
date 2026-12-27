using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;

public static class CircuitBuild
{
    public static void Linux() => Build(BuildTarget.StandaloneLinux64,"Linux/TripleA.x86_64");
    public static void Windows() => Build(BuildTarget.StandaloneWindows64,"Windows/TripleA.exe");
    static void Build(BuildTarget target, string output)
    {
        const string path="Assets/TimeTrial.unity";
        if(!File.Exists(path)){
            var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            if(!EditorSceneManager.SaveScene(scene,path))throw new IOException(path);
        }
        EditorBuildSettings.scenes=new[]{new EditorBuildSettingsScene(path,true)};
        PlayerSettings.companyName="Triple A";
        PlayerSettings.productName="TRIPLE A";
        PlayerSettings.fullScreenMode=UnityEngine.FullScreenMode.Windowed;
        PlayerSettings.defaultScreenWidth=1280;
        PlayerSettings.defaultScreenHeight=720;
        PlayerSettings.resizableWindow=true;
        AssetDatabase.SaveAssets();
        var report=BuildPipeline.BuildPlayer(new[]{path},"Builds/"+output,target,BuildOptions.None);
        if(report.summary.result!=BuildResult.Succeeded)throw new Exception("Build failed: "+report.summary.result);
    }
}
